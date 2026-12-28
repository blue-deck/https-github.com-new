import { openPhotoLink } from "../../../lib/photoLinksServer";
import { loadPhoto, NoPhotoError, photoAs } from "../../../lib/photoServer";
import { photoSizes, type PhotoSize } from "../../../lib/photoSizes";
import { consumeRequestRateLimit } from "../../../lib/requestRateLimitServer";
import { noteFailure } from "../../../lib/siteErrorsServer";
import { getClientIp } from "../../../lib/turnstileServer";

export const runtime = "nodejs";

// Behind a link is always the same picture.
const keptSeconds = 7 * 24 * 60 * 60;
// Other websites cannot show it as theirs.
const headers = { "Cross-Origin-Resource-Policy": "same-origin" };

/** Every photo of a member or a yacht, in the size its place needs. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ link: string }> },
) {
  const limit = consumeRequestRateLimit(
    `photos:${getClientIp(request) || "unknown"}`,
    900,
    60_000,
  );
  if (!limit.allowed) {
    return noPhoto(429, { "Retry-After": String(limit.retryAfterSeconds) });
  }
  const photo = openPhotoLink((await params).link);
  const size = requestedSize(new URL(request.url).searchParams);
  if (!photo || !size) return noPhoto(404);

  try {
    const picture = await photoAs(size, await loadPhoto(photo));
    const left = photo.until - Math.floor(Date.now() / 1_000);
    return new Response(new Uint8Array(picture), {
      headers: {
        ...headers,
        "Content-Type": "image/webp",
        "Content-Length": String(picture.byteLength),
        // One that every visitor may see is also kept close to all of them.
        "Cache-Control": photo.open
          ? `public, max-age=${keptSeconds}, s-maxage=${left}, immutable`
          : `private, max-age=${keptSeconds}, immutable`,
      },
    });
  } catch (error) {
    if (error instanceof NoPhotoError) return noPhoto(404);
    noteFailure("photos", "not_delivered", error, { bucket: photo.bucket });
    return noPhoto(502);
  }
}

/** Nothing but a known size, so that nobody can ask past the kept ones. */
function requestedSize(search: URLSearchParams): PhotoSize | null {
  const [[name, value] = [], ...more] = [...search];
  return name === "size" && !more.length
    ? photoSizes.find((size) => size === value) || null
    : null;
}

function noPhoto(status: number, more?: HeadersInit) {
  return new Response(null, {
    status,
    headers: { ...headers, "Cache-Control": "no-store", ...more },
  });
}
