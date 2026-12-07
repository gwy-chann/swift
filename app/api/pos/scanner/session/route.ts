import type { NextRequest } from "next/server";
import { handleScannerSessionPost } from "@/lib/pos/scanner-route-handlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<Response> {
  return handleScannerSessionPost(request);
}
