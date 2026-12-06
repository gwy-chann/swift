import { handleAiChatPost } from "@/lib/ai/chat-service";

export const dynamic = "force-dynamic";

/**
 * POST /api/ai/chat
 * Server-side Read-Only SWIFT AI Assistant endpoint powered by Google Gemini API.
 * Enforces Supabase authentication and Active Admin/Cashier RBAC.
 */
export async function POST(request: Request): Promise<Response> {
  return handleAiChatPost(request);
}
