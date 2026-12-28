import "server-only";

type Refusal = {
  ok: false;
  error: "content-type" | "invalid" | "too-large";
};

export type LimitedJsonObjectResult =
  { ok: true; value: Record<string, unknown> } | Refusal;

const utf8Decoder = new TextDecoder("utf-8", { fatal: true });

/** Reads a JSON object without ever keeping more than `maximumBytes`. */
export async function readLimitedJsonObject(
  request: Request,
  maximumBytes: number,
): Promise<Record<string, unknown> | null> {
  const result = await readLimitedJsonObjectDetailed(request, maximumBytes);
  return result.ok ? result.value : null;
}

export async function readLimitedJsonObjectDetailed(
  request: Request,
  maximumBytes: number,
): Promise<LimitedJsonObjectResult> {
  if (mediaType(request) !== "application/json") {
    return { ok: false, error: "content-type" };
  }
  const body = await readLimitedBytes(request, maximumBytes);
  if (!body.ok) return body;
  try {
    const value: unknown = JSON.parse(utf8Decoder.decode(body.bytes));
    if (isPlainRecord(value)) return { ok: true, value };
  } catch {
    // It is no JSON at all.
  }
  return { ok: false, error: "invalid" };
}

/** Reads a form with a file in the same careful way. */
export async function readLimitedForm(
  request: Request,
  maximumBytes: number,
): Promise<{ ok: true; form: FormData } | Refusal> {
  if (mediaType(request) !== "multipart/form-data") {
    return { ok: false, error: "content-type" };
  }
  const body = await readLimitedBytes(request, maximumBytes);
  if (!body.ok) return body;
  try {
    // The mark between the fields stands in the header.
    const headers = {
      "content-type": request.headers.get("content-type") || "",
    };
    const form = await new Response(body.bytes, { headers }).formData();
    return { ok: true, form };
  } catch {
    return { ok: false, error: "invalid" };
  }
}

function mediaType(request: Request) {
  return (request.headers.get("content-type") || "")
    .split(";", 1)[0]
    .trim()
    .toLowerCase();
}

/**
 * Content-Length is only an early rejection hint; the streamed byte count is
 * the authoritative limit for chunked and dishonest requests.
 */
async function readLimitedBytes(
  request: Request,
  maximumBytes: number,
): Promise<{ ok: true; bytes: Uint8Array<ArrayBuffer> } | Refusal> {
  const announced = request.headers.get("content-length");
  if (announced !== null) {
    const size = Number(announced);
    if (!Number.isSafeInteger(size) || size < 0 || size > maximumBytes) {
      return { ok: false, error: "too-large" };
    }
  }
  if (!request.body) return { ok: false, error: "invalid" };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.byteLength) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maximumBytes) {
        await reader
          .cancel("request body limit exceeded")
          .catch(() => undefined);
        return { ok: false, error: "too-large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, error: "invalid" };
  } finally {
    reader.releaseLock();
  }
  if (totalBytes === 0) return { ok: false, error: "invalid" };

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
