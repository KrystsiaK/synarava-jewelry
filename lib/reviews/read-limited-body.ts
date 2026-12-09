/**
 * Read a request body with a hard byte cap — works without Content-Length
 * (chunked / streamed uploads) and rejects oversize before buffering the rest.
 */
export type LimitedBodyResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; reason: "too_large" };

export async function readRequestBodyLimited(
  request: Request,
  maxBytes: number,
): Promise<LimitedBodyResult> {
  const body = request.body;
  if (!body) {
    return { ok: true, bytes: new Uint8Array() };
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("body too large");
        return { ok: false, reason: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel("read failed").catch(() => undefined);
    throw new Error("Failed to read request body.");
  }

  if (chunks.length === 0) return { ok: true, bytes: new Uint8Array() };
  if (chunks.length === 1) return { ok: true, bytes: chunks[0]! };

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes: merged };
}

/** Build a Request whose body is the already-capped bytes for formData(). */
export function requestFromLimitedBytes(
  original: Request,
  bytes: Uint8Array,
): Request {
  const headers = new Headers(original.headers);
  headers.delete("content-length");
  headers.set("content-length", String(bytes.byteLength));
  return new Request(original.url, {
    method: original.method,
    headers,
    body: bytes,
    // duplex required by undici when streaming a body from another request shape
    duplex: "half",
  } as RequestInit);
}
