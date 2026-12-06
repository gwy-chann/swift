/**
 * Canonical Contracts for SWIFT Floating AI Assistant (SIAA-128)
 */

export type AiRoleScope = "admin" | "cashier";
export type AiChatRole = "user" | "assistant";

export interface AiChatMessage {
  role: AiChatRole;
  content: string;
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
  | "AI_NOT_CONFIGURED"
  | "AI_UPSTREAM_ERROR";

export interface AiChatErrorResponse {
  error: string;
  code: AiChatErrorCode;
}

export interface AiAuthProfile {
  role: string | null;
  status: string | null;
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
  MAX_MESSAGE_LENGTH: 4000,
  DEFAULT_MODEL: "gemini-2.5-flash",
} as const;
