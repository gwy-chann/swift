import { AI_CHAT_LIMITS, type AiChatMessage } from "./types.ts";

/**
 * Truncates conversation history to the most recent `maxMessages` entries
 * (default: 8 messages / 4 user-assistant pairs) so Gemini token usage stays bounded.
 */
export function truncateConversationHistory(
  messages: readonly AiChatMessage[],
  maxMessages: number = AI_CHAT_LIMITS.MAX_CONTEXT_MESSAGES
): AiChatMessage[] {
  const safeLimit = Math.max(1, Math.floor(maxMessages));
  if (messages.length <= safeLimit) {
    return messages.map((msg) => ({ ...msg }));
  }
  return messages.slice(-safeLimit).map((msg) => ({ ...msg }));
}

export interface CappedToolPayloadResult {
  serialized: string;
  truncated: boolean;
  byteLength: number;
}

/**
 * Serializes and bounds DB tool result payloads sent to Gemini so large
 * inventory/sales queries cannot blow the free-tier context window.
 */
export function capToolPayload(
  payload: unknown,
  maxBytes: number = AI_CHAT_LIMITS.MAX_TOOL_PAYLOAD_BYTES
): CappedToolPayloadResult {
  const safeMaxBytes = Math.max(256, Math.floor(maxBytes));
  const raw =
    typeof payload === "string" ? payload : JSON.stringify(payload ?? null);
  const rawBytes = Buffer.byteLength(raw, "utf8");

  if (rawBytes <= safeMaxBytes) {
    return {
      serialized: raw,
      truncated: false,
      byteLength: rawBytes,
    };
  }

  // If payload is an array, progressively trim items and wrap with truncation metadata
  if (Array.isArray(payload)) {
    const kept: unknown[] = [];
    for (const item of payload) {
      const candidate = JSON.stringify({
        items: [...kept, item],
        truncated: true,
        returnedCount: kept.length + 1,
        totalCount: payload.length,
      });
      if (Buffer.byteLength(candidate, "utf8") > safeMaxBytes) {
        break;
      }
      kept.push(item);
    }

    const bounded = JSON.stringify({
      items: kept,
      truncated: true,
      returnedCount: kept.length,
      totalCount: payload.length,
    });
    return {
      serialized: bounded,
      truncated: true,
      byteLength: Buffer.byteLength(bounded, "utf8"),
    };
  }

  // Fallback for large strings or objects: UTF-8 safe byte slice with truncation marker
  const suffix = "...[truncated]";
  const budget = Math.max(32, safeMaxBytes - Buffer.byteLength(suffix, "utf8"));
  const sliced = Buffer.from(raw, "utf8").subarray(0, budget).toString("utf8");
  const bounded = `${sliced}${suffix}`;

  return {
    serialized: bounded,
    truncated: true,
    byteLength: Buffer.byteLength(bounded, "utf8"),
  };
}
