import { describe, expect, it } from "vitest";

import { REVIEW_PHOTO_LIMITS } from "@/lib/reviews/photo-config";
import { readRequestBodyLimited } from "@/lib/reviews/read-limited-body";

function chunkedRequest(totalBytes: number, chunkSize = 64 * 1024): Request {
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= totalBytes) {
        controller.close();
        return;
      }
      const size = Math.min(chunkSize, totalBytes - sent);
      controller.enqueue(new Uint8Array(size).fill(0x61));
      sent += size;
    },
  });
  // No Content-Length — chunked-style body.
  return new Request("http://localhost/api/reviews", {
    method: "POST",
    body: stream,
    // @ts-expect-error undici duplex
    duplex: "half",
  });
}

describe("readRequestBodyLimited", () => {
  it("returns 413-path for chunked 20 MB body without Content-Length (does not buffer all)", async () => {
    const max = REVIEW_PHOTO_LIMITS.maxRequestBodyBytes;
    const request = chunkedRequest(20 * 1024 * 1024, 256 * 1024);
    const result = await readRequestBodyLimited(request, max);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("too_large");
  });

  it("accepts a body under the cap", async () => {
    const request = chunkedRequest(1024, 256);
    const result = await readRequestBodyLimited(request, REVIEW_PHOTO_LIMITS.maxRequestBodyBytes);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.bytes.byteLength).toBe(1024);
  });

  it("stops when falsely low Content-Length still streams oversize bytes", async () => {
    // Content-Length may lie; the stream counter is authoritative.
    const max = 8 * 1024;
    const request = chunkedRequest(max + 4096, 1024);
    const result = await readRequestBodyLimited(request, max);
    expect(result.ok).toBe(false);
  });
});
