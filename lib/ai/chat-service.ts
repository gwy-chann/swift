import { resolveAiChatAuth } from "./auth-guard.ts";
import { AiConfigurationError, generateGeminiReply } from "./gemini-client.ts";
import { evaluateInputGuardrails, sanitizeAiReply } from "./guardrails.ts";
import { validateAiChatRequest } from "./validation.ts";
import type {
  AiAuthEvaluation,
  AiChatErrorResponse,
  AiChatMessage,
  AiChatResponse,
  AiRoleScope,
} from "./types.ts";

export interface AiChatHandlerDeps {
  resolveAuth?: () => Promise<AiAuthEvaluation>;
  generateReply?: (params: {
    messages: AiChatMessage[];
    roleScope: AiRoleScope;
  }) => Promise<string>;
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  "Content-Type": "application/json",
};

function jsonResponse(
  body: AiChatResponse | AiChatErrorResponse,
  status: number
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: NO_STORE_HEADERS,
  });
}

/**
 * Core HTTP handler for POST /api/ai/chat with injectable dependencies for deterministic testing.
 */
export async function handleAiChatPost(
  request: Request,
  deps: AiChatHandlerDeps = {}
): Promise<Response> {
  const resolveAuth = deps.resolveAuth ?? resolveAiChatAuth;
  const generateReply = deps.generateReply ?? generateGeminiReply;

  // 1. Authenticate & authorize user via Supabase session + Profile role/status
  const auth = await resolveAuth();
  if (!auth.allowed) {
    return jsonResponse(
      {
        error: auth.error,
        code: auth.code,
      },
      auth.status
    );
  }

  // 2. Parse & validate JSON request body
  let parsedBody: unknown;
  try {
    parsedBody = await request.json();
  } catch {
    return jsonResponse(
      {
        error: "Invalid JSON request body.",
        code: "INVALID_REQUEST",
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
      },
      400
    );
  }

  // 3. Evaluate deterministic server-side guardrails before invoking Gemini (preserves free-tier quota)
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

  // 4. Call Gemini API server-side & sanitize output for defense-in-depth
  try {
    const rawReply = await generateReply({
      messages: validation.data.messages,
      roleScope: auth.roleScope,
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
    if (err instanceof AiConfigurationError) {
      return jsonResponse(
        {
          error: err.message,
          code: "AI_NOT_CONFIGURED",
        },
        503
      );
    }

    console.error("[POST /api/ai/chat] Gemini generation error:", err);
    return jsonResponse(
      {
        error: "Unable to generate a response right now. Please try again in a moment.",
        code: "AI_UPSTREAM_ERROR",
      },
      502
    );
  }
}
