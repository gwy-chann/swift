import { GoogleGenAI } from "@google/genai";
import { AI_CHAT_LIMITS, type AiChatMessage, type AiRoleScope } from "./types.ts";

export class AiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiConfigurationError";
  }
}

export function buildSwiftSystemInstruction(roleScope: AiRoleScope): string {
  const roleLabel = roleScope === "admin" ? "Admin" : "Cashier";
  return [
    "You are the SWIFT AI Assistant for SWIFT (Motorcycle Parts POS & Repair Shop Management System).",
    `Current authenticated user role scope: ${roleLabel}.`,
    "Strict operating mode: READ-ONLY assistant.",
    "- Never claim to modify, create, delete, adjust stock, process sales, change prices, or mutate any database record.",
    "- If the user asks to perform a write or mutating action, politely explain that you are a read-only assistant and guide them to the appropriate SWIFT screen.",
    "- Keep responses concise, accurate, and formatted cleanly using Markdown bullet points, inline code for SKUs/codes, and compact tables when helpful.",
    "- Use Philippine Peso (₱) formatting when discussing currency amounts.",
  ].join("\n");
}

export async function generateGeminiReply(params: {
  messages: AiChatMessage[];
  roleScope: AiRoleScope;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiConfigurationError(
      "AI Assistant is not configured on the server (missing GEMINI_API_KEY)."
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || AI_CHAT_LIMITS.DEFAULT_MODEL;
  const ai = new GoogleGenAI({ apiKey });

  const contents = params.messages.map((msg) => ({
    role: msg.role === "assistant" ? "model" : "user",
    parts: [{ text: msg.content }],
  }));

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: buildSwiftSystemInstruction(params.roleScope),
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  return text;
}
