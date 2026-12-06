import {
  AI_CHAT_LIMITS,
  type AiChatMessage,
  type AiChatRequest,
} from "./types.ts";

export type AiChatValidationResult =
  | { valid: true; data: AiChatRequest }
  | { valid: false; error: string };

type SingleMessageValidationResult =
  | { valid: true; message: AiChatMessage }
  | { valid: false; error: string };

function validateSingleMessage(
  item: unknown,
  index: number
): SingleMessageValidationResult {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return {
      valid: false,
      error: `messages[${index}] must be an object with role and content.`,
    };
  }

  const { role, content } = item as { role?: unknown; content?: unknown };
  if (role !== "user" && role !== "assistant") {
    return {
      valid: false,
      error: `messages[${index}].role must be either "user" or "assistant".`,
    };
  }

  if (typeof content !== "string" || content.trim().length === 0) {
    return {
      valid: false,
      error: "Message cannot be empty. Please enter a question before sending.",
    };
  }

  const trimmed = content.trim();
  const maxLen =
    role === "user"
      ? AI_CHAT_LIMITS.MAX_USER_MESSAGE_LENGTH
      : AI_CHAT_LIMITS.MAX_ASSISTANT_MESSAGE_LENGTH;

  if (trimmed.length > maxLen) {
    const error =
      role === "user"
        ? `Message exceeds the ${AI_CHAT_LIMITS.MAX_USER_MESSAGE_LENGTH.toLocaleString("en-US")}-character limit (${trimmed.length.toLocaleString("en-US")} characters). Please shorten your question.`
        : `messages[${index}].content exceeds maximum length of ${maxLen} characters.`;
    return { valid: false, error };
  }

  return { valid: true, message: { role, content: trimmed } };
}

/**
 * Validates incoming POST /api/ai/chat JSON payload.
 * Enforces:
 *  - Non-empty messages array up to MAX_MESSAGES
 *  - Non-empty, non-whitespace content
 *  - User messages <= 1,000 characters (SIAA-135)
 *  - Historical assistant messages <= 4,000 characters
 *  - Latest message must come from the user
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
    const itemResult = validateSingleMessage(candidate.messages[i], i);
    if (!itemResult.valid) {
      return { valid: false, error: itemResult.error };
    }
    normalizedMessages.push(itemResult.message);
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
