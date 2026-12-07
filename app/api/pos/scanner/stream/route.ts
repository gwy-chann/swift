import type { NextRequest } from "next/server";
import { handleScannerStreamGet } from "@/lib/pos/scanner-route-handlers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  return handleScannerStreamGet(request);
}
