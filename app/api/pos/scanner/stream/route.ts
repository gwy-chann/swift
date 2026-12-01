import { NextResponse, type NextRequest } from "next/server";
import { scannerHub } from "@/lib/pos/scanner-hub";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const sessionKey = request.nextUrl.searchParams.get("sessionKey");
  if (!sessionKey) {
    return new NextResponse("Missing sessionKey", { status: 400 });
  }

  const responseStream = new TransformStream();
  const writer = responseStream.writable.getWriter();
  const encoder = new TextEncoder();
  let isClosed = false;

  const safeWrite = (chunk: string) => {
    if (isClosed) return;
    writer.write(encoder.encode(chunk)).catch(() => {
      // Ignore write error on dropped connection
    });
  };

  // Send SSE initial connection acknowledgement
  safeWrite(`event: READY\ndata: {"status":"READY"}\n\n`);

  // Periodic keep-alive comment prevents ngrok / reverse proxies from
  // closing idle SSE connections with ERR_NGROK_3004.
  const keepAliveTimer = setInterval(() => {
    safeWrite(`: keep-alive\n\n`);
  }, 20000);

  const unsubscribe = scannerHub.subscribe(sessionKey, (event, payload) => {
    const data = JSON.stringify(payload || {});
    safeWrite(`event: ${event}\ndata: ${data}\n\n`);
  });

  request.signal.addEventListener("abort", () => {
    isClosed = true;
    clearInterval(keepAliveTimer);
    unsubscribe();
    try {
      writer.close();
    } catch {}
  });

  return new Response(responseStream.readable, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
