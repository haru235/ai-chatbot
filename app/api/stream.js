import { NextResponse } from "next/server";

// A streamed response of JSON objects, one per line (NDJSON). `work` gets a
// send(object) function; the stream closes when it finishes. Errors are the
// caller's to catch and send in a form the page understands.
export function streamJsonLines(work) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data) => controller.enqueue(encoder.encode(JSON.stringify(data) + "\n"));
      try {
        await work(send);
      } finally {
        controller.close();
      }
    },
  });
  return new NextResponse(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform" },
  });
}
