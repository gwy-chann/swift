import type { NextRequest } from "next/server";
import { handleScannerEventPost } from "@/lib/pos/scanner-route-handlers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<Response> {
  return handleScannerEventPost(request);
}
