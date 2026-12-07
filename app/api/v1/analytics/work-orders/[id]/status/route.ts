import type { NextRequest } from "next/server";
import { handleWorkOrderStatusPatch } from "@/lib/workshop/work-order-status-route";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const { id } = await context.params;
  return handleWorkOrderStatusPatch(request, id);
}
