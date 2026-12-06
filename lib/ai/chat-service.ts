import { evaluateActionRefusal } from "./action-refusal.ts";
import { resolveAiChatAuth } from "./auth-guard.ts";
import { truncateConversationHistory } from "./context-bounds.ts";
import {
  AiConfigurationError,
  AiTimeoutError,
  AiUpstreamBusyError,
  classifyGeminiError,
  generateGeminiReply,
} from "./gemini-client.ts";
import { evaluateInputGuardrails, sanitizeAiReply } from "./guardrails.ts";
import { defaultAiRateLimiter } from "./rate-limiter.ts";
import { validateAiChatRequest } from "./validation.ts";
import {
  AI_CHAT_LIMITS,
  type AiAuthEvaluation,
  type AiChatErrorCode,
  type AiChatErrorResponse,
  type AiChatMessage,
  type AiChatResponse,
  type AiRateLimiter,
  type AiRoleScope,
} from "./types.ts";

export interface AiStructuredErrorLog {
  event: "ai_chat_error" | "ai_chat_rate_limited";
  code: AiChatErrorCode;
  status: number;
  userId: string;
  roleScope: AiRoleScope;
  durationMs: number;
  reason: string;
}

export interface AiChatHandlerDeps {
  resolveAuth?: () => Promise<AiAuthEvaluation>;
  generateReply?: (params: {
    messages: AiChatMessage[];
    roleScope: AiRoleScope;
    userId?: string;
  }) => Promise<string>;
  rateLimiter?: AiRateLimiter;
  logError?: (entry: AiStructuredErrorLog) => void;
  now?: () => number;
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  "Content-Type": "application/json",
};

export const AI_USER_FACING_ERRORS = {
  BUSY: "The AI assistant is temporarily busy. Please try again in a moment.",
  UNAVAILABLE:
    "The AI assistant is temporarily unavailable. Please try again in a moment.",
  NOT_CONFIGURED:
    "The AI assistant is currently unavailable. Please contact an administrator.",
} as const;

function jsonResponse(
  body: AiChatResponse | AiChatErrorResponse,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...NO_STORE_HEADERS,
      ...extraHeaders,
    },
  });
}

function defaultLogError(entry: AiStructuredErrorLog): void {
  console.error("[POST /api/ai/chat]", JSON.stringify(entry));
}

function formatRateLimitMessage(
  window: "minute" | "day",
  retryAfterSeconds: number
): string {
  if (window === "day") {
    return "You have reached your daily AI assistant limit. Please try again later.";
  }
  const unit = retryAfterSeconds === 1 ? "second" : "seconds";
  return `You've sent too many requests. Please wait ${retryAfterSeconds} ${unit} before trying again.`;
}

/**
 * Core HTTP handler for POST /api/ai/chat with injectable dependencies for deterministic testing.
 * Enforces:
 *  1. Supabase Auth + Active Admin/Cashier RBAC (401/403)
 *  2. JSON + Input Length Validation (400; <= 1,000 chars for user messages)
 *  3. Per-User Sliding-Window Rate Limiting (429 + Retry-After; 15/min, 150/day)
 *  4. Conversation History Truncation (last 8 messages)
 *  5. Bounded Gemini Invocation & Sanitized Error Recovery (503/504/502)
 */
export async function handleAiChatPost(
  request: Request,
  deps: AiChatHandlerDeps = {}
): Promise<Response> {
  const resolveAuth = deps.resolveAuth ?? resolveAiChatAuth;
  const generateReply = deps.generateReply ?? generateGeminiReply;
  const rateLimiter = deps.rateLimiter ?? defaultAiRateLimiter;
  const logError = deps.logError ?? defaultLogError;
  const now = deps.now ?? (() => Date.now());
  const startedAt = now();

  // 1. Authenticate & authorize user via Supabase session + Profile role/status
  const auth = await resolveAuth();
  if (!auth.allowed) {
    return jsonResponse(
      {
        error: auth.error,
        code: auth.code,
        retryable: false,
      },
      auth.status
    );
  }

  // 2. Parse & validate JSON request body before consuming rate-limit quota
  let parsedBody: unknown;
  try {
    parsedBody = await request.json();
  } catch {
    return jsonResponse(
      {
        error: "Invalid JSON request body.",
        code: "INVALID_REQUEST",
        retryable: false,
      },
      400
    );
  }

  const validation = validateAiChatRequest(parsedBody);
  if (!validation.valid) {
    return jsonResponse(
      {
        error: validation.error,
        code: "INVALID_REQUEST",
        retryable: false,
      },
      400
    );
  }

  // 3. Evaluate deterministic server-side guardrails before rate-limit/Gemini (preserves free-tier quota)
  const latestUserMessage =
    validation.data.messages[validation.data.messages.length - 1];
  const guardrailCheck = evaluateInputGuardrails(
    latestUserMessage.content,
    auth.roleScope
  );
  if (guardrailCheck.blocked) {
    return jsonResponse(
      {
        reply: guardrailCheck.refusalReply,
        roleScope: auth.roleScope,
      },
      200
    );
  }

  // 3b. SIAA-133 Pre-flight Read-Only Action-Refusal Guardrail
  const actionRefusal = evaluateActionRefusal(
    latestUserMessage.content,
    auth.roleScope
  );
  if (actionRefusal.refused) {
    return jsonResponse(
      {
        reply: actionRefusal.reply,
        roleScope: auth.roleScope,
      },
      200
    );
  }

  // 4. Enforce per-user sliding-window rate limit (15 req/min, 150 req/day)
  const limitDecision = rateLimiter.consume(auth.userId);
  if (!limitDecision.allowed) {
    logError({
      event: "ai_chat_rate_limited",
      code: "RATE_LIMITED",
      status: 429,
      userId: auth.userId,
      roleScope: auth.roleScope,
      durationMs: Math.max(0, now() - startedAt),
      reason: `Exceeded ${limitDecision.window} rate limit (retryAfter=${limitDecision.retryAfterSeconds}s)`,
    });

    return jsonResponse(
      {
        error: formatRateLimitMessage(
          limitDecision.window,
          limitDecision.retryAfterSeconds
        ),
        code: "RATE_LIMITED",
        retryable: true,
        retryAfterSeconds: limitDecision.retryAfterSeconds,
      },
      429,
      {
        "Retry-After": String(limitDecision.retryAfterSeconds),
      }
    );
  }

  // 5. Truncate conversation history to the most recent 8 messages (4 user/assistant pairs)
  const boundedMessages = truncateConversationHistory(
    validation.data.messages,
    AI_CHAT_LIMITS.MAX_CONTEXT_MESSAGES
  );

  // 6. Call Gemini API server-side (read-only tool layer) with output sanitization & safe error classification
  try {
    const rawReply = await generateReply({
      messages: boundedMessages,
      roleScope: auth.roleScope,
      userId: auth.userId,
    });
    const sanitized = sanitizeAiReply(rawReply, auth.roleScope);

    return jsonResponse(
      {
        reply: sanitized.reply,
        roleScope: auth.roleScope,
      },
      200
    );
  } catch (err) {
    const classified = classifyGeminiError(err);
    const durationMs = Math.max(0, now() - startedAt);

    if (classified instanceof AiConfigurationError) {
      logError({
        event: "ai_chat_error",
        code: "AI_NOT_CONFIGURED",
        status: 503,
        userId: auth.userId,
        roleScope: auth.roleScope,
        durationMs,
        reason: "Missing server AI configuration",
      });
      return jsonResponse(
        {
          error: AI_USER_FACING_ERRORS.NOT_CONFIGURED,
          code: "AI_NOT_CONFIGURED",
          retryable: false,
        },
        503
      );
    }

    if (classified instanceof AiUpstreamBusyError) {
      logError({
        event: "ai_chat_error",
        code: "AI_UPSTREAM_BUSY",
        status: 503,
        userId: auth.userId,
        roleScope: auth.roleScope,
        durationMs,
        reason: "Upstream Gemini 429 / RESOURCE_EXHAUSTED",
      });
      return jsonResponse(
        {
          error: AI_USER_FACING_ERRORS.BUSY,
          code: "AI_UPSTREAM_BUSY",
          retryable: true,
        },
        503
      );
    }

    if (classified instanceof AiTimeoutError) {
      logError({
        event: "ai_chat_error",
        code: "AI_TIMEOUT",
        status: 504,
        userId: auth.userId,
        roleScope: auth.roleScope,
        durationMs,
        reason: "Upstream Gemini request timed out",
      });
      return jsonResponse(
        {
          error: AI_USER_FACING_ERRORS.BUSY,
          code: "AI_TIMEOUT",
          retryable: true,
        },
        504
      );
    }

    logError({
      event: "ai_chat_error",
      code: "AI_UPSTREAM_ERROR",
      status: 502,
      userId: auth.userId,
      roleScope: auth.roleScope,
      durationMs,
      reason: classified.name || "Unexpected upstream error",
    });

    return jsonResponse(
      {
        error: AI_USER_FACING_ERRORS.UNAVAILABLE,
        code: "AI_UPSTREAM_ERROR",
        retryable: true,
      },
      502
    );
  }
}
