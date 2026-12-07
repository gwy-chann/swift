/**
 * Shared Domain Types & Contracts for SWIFT AI Assistant (SIAA-128, SIAA-135)
 */

export type AiRoleScope = "admin" | "cashier";
export type AiChatRole = "user" | "assistant";

export interface AiChatMessage {
  role: AiChatRole;
  content: string;
}

export interface ClientChatMessage extends AiChatMessage {
  id: string;
  createdAt: string;
}

export interface AiChatRequest {
  messages: AiChatMessage[];
}

export interface AiChatResponse {
  reply: string;
  roleScope: AiRoleScope;
}

export type AiChatErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN_ROLE"
  | "INACTIVE_ACCOUNT"
  | "INVALID_REQUEST"
  | "RATE_LIMITED"
  | "AI_NOT_CONFIGURED"
  | "AI_UPSTREAM_BUSY"
  | "AI_TIMEOUT"
  | "AI_UPSTREAM_ERROR";

export interface AiChatErrorResponse {
  error: string;
  code: AiChatErrorCode;
  retryable?: boolean;
  retryAfterSeconds?: number;
}

export type AiRateLimitDecision =
  | {
      allowed: true;
      remainingMinute: number;
      remainingDay: number;
    }
  | {
      allowed: false;
      window: "minute" | "day";
      retryAfterSeconds: number;
      remainingMinute: number;
      remainingDay: number;
    };

export interface AiRateLimiter {
  consume: (userId: string) => AiRateLimitDecision;
  reset?: (userId?: string) => void;
}

export interface AiAuthProfile {
  role: string | null | undefined;
  status: string | null | undefined;
}

export type AiAuthEvaluation =
  | {
      allowed: true;
      userId: string;
      roleScope: AiRoleScope;
    }
  | {
      allowed: false;
      status: 401 | 403;
      code: "UNAUTHENTICATED" | "FORBIDDEN_ROLE" | "INACTIVE_ACCOUNT";
      error: string;
    };

export const AI_CHAT_LIMITS = {
  MAX_MESSAGES: 40,
  MAX_USER_MESSAGE_LENGTH: 1000,
  MAX_ASSISTANT_MESSAGE_LENGTH: 4000,
  /** @deprecated Prefer MAX_USER_MESSAGE_LENGTH / MAX_ASSISTANT_MESSAGE_LENGTH */
  MAX_MESSAGE_LENGTH: 1000,
  MAX_CONTEXT_MESSAGES: 8,
  MAX_OUTPUT_TOKENS: 768,
  REQUEST_TIMEOUT_MS: 20_000,
  MAX_TOOL_PAYLOAD_BYTES: 16_384,
  RATE_LIMIT_PER_MINUTE: 15,
  RATE_LIMIT_PER_DAY: 150,
  MINUTE_WINDOW_MS: 60_000,
  DAY_WINDOW_MS: 86_400_000,
  DEFAULT_MODEL: "gemini-3.5-flash-lite",
  FALLBACK_MODEL: "gemini-3.5-flash",
} as const;
