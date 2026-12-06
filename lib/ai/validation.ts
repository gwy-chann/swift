import { AI_CHAT_LIMITS, type AiChatMessage, type AiChatRequest } from "./types.ts";

export type AiChatValidationResult =
  | { valid: true; data: AiChatRequest }
  | { valid: false; error: string };

/**
 * Validates incoming POST /api/ai/chat JSON payload.
 */
export function validateAiChatRequest(body: unknown): AiChatValidationResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      valid: false,
      error: "Request body must be a JSON object containing a messages array.",
    };
  }

  const candidate = body as { messages?: unknown };
  if (!Array.isArray(candidate.messages) || candidate.messages.length === 0) {
    return {
      valid: false,
      error: "messages must be a non-empty array of chat messages.",
    };
  }

  if (candidate.messages.length > AI_CHAT_LIMITS.MAX_MESSAGES) {
    return {
      valid: false,
      error: `Conversation exceeds maximum of ${AI_CHAT_LIMITS.MAX_MESSAGES} messages. Please start a New Chat.`,
    };
  }

  const normalizedMessages: AiChatMessage[] = [];

  for (let i = 0; i < candidate.messages.length; i += 1) {
    const item = candidate.messages[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return {
        valid: false,
        error: `messages[${i}] must be an object with role and content.`,
      };
    }

    const { role, content } = item as { role?: unknown; content?: unknown };
    if (role !== "user" && role !== "assistant") {
      return {
        valid: false,
        error: `messages[${i}].role must be either "user" or "assistant".`,
      };
    }

    if (typeof content !== "string" || content.trim().length === 0) {
      return {
        valid: false,
        error: `messages[${i}].content must be a non-empty string.`,
      };
    }

    const trimmed = content.trim();
    if (trimmed.length > AI_CHAT_LIMITS.MAX_MESSAGE_LENGTH) {
      return {
        valid: false,
        error: `messages[${i}].content exceeds maximum length of ${AI_CHAT_LIMITS.MAX_MESSAGE_LENGTH} characters.`,
      };
    }

    normalizedMessages.push({ role, content: trimmed });
  }

  const lastMessage = normalizedMessages[normalizedMessages.length - 1];
  if (lastMessage.role !== "user") {
    return {
      valid: false,
      error: "The latest message in the conversation must be from the user.",
    };
  }

  return {
    valid: true,
    data: { messages: normalizedMessages },
  };
}
