import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { signCrewPortfolioReference } from "../../../../lib/signedLinksServer";
import {
  loadCrewCardMediaSource,
  loadCrewCvContext,
  loadCrewRecordMediaSource,
} from "../../../../lib/findCrewData";
import { safePublicMediaUrl } from "../../../../lib/publicCrewSafety";
import { withoutHiddenPhotoDetails } from "../../../../lib/imageMetadataServer";
import {
  hasExpectedRasterSignature,
  safeRasterImageContentTypes,
} from "../../../../lib/imageSafetyServer";
import { consumeRequestRateLimit } from "../../../../lib/requestRateLimitServer";
import { noteFailure } from "../../../../lib/siteErrorsServer";
import { resolveSupabaseUrl } from "../../../../lib/supabaseConfig";
import { getClientIp } from "../../../../lib/turnstileServer";
import { canViewCrewCv } from "../../../../lib/crewCvAccessServer";
import { authenticatedEmployerClients } from "../../../../lib/employerAccessServer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const maximumSourceBytes = 10 * 1024 * 1024;
const sourceTimeoutMilliseconds = 15_000;
const sourceLinkSeconds = 5 * 60;
const safeResponseHeaders = {
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

type RouteContext = {
  params: Promise<{ crewId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const rateLimit = consumeRequestRateLimit(
    `find-crew-media:${getClientIp(request) || "unknown"}`,
    150,
    60_000,
  );
  if (!rateLimit.allowed) {
    return mediaError(429, rateLimit.retryAfterSeconds);
  }

  const { crewId } = await context.params;
  const mediaRequest = parseMediaRequest(request);
  if (!mediaRequest) return mediaError(404);

  let source = "";
  try {
    const crew = await loadCrewCvContext(crewId);
    if (!crew) return mediaError(404);

    // Avatar and the first gallery slots stay public while the member is
    // listed in Find Crew. Everything else belongs to the full Crew Portal /
    // CV and follows the same canViewCrewCv rule as its data.
    const { listed } = crew;
    const cardMedia =
      mediaRequest.kind === "avatar" || mediaRequest.kind === "gallery";
    if (!listed || !cardMedia) {
      const denied = await crewCvMediaDenied(request, crew);
      if (denied) return listed ? denied : mediaError(404);
    }

    source =
      mediaRequest.kind === "avatar" || mediaRequest.kind === "gallery"
        ? await loadCrewCardMediaSource(
            crew,
            mediaRequest.kind,
            mediaRequest.slot,
          )
        : await loadCrewRecordMediaSource(
            crew,
            mediaRequest.kind,
            mediaRequest.id,
          );
  } catch (error) {
    noteFailure("find-crew", "photo_not_loaded", error);
    return mediaError(503);
  }

  const safeSource = safePublicMediaUrl(source);
  if (!safeSource) return mediaError(404);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  if (!supabaseUrl || !serviceRoleKey) return mediaError(503);

  const serviceClient = createClient(resolveSupabaseUrl(supabaseUrl), serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signedSource = await signCrewPortfolioReference(
    serviceClient,
    safeSource,
    [],
    resolveSupabaseUrl(supabaseUrl),
    sourceLinkSeconds,
  );
  if (!signedSource) return mediaError(404);

  return proxyMedia(
    signedSource,
    mediaRequest.kind === "avatar" ? "avatar" : "gallery",
    safeUpstreamAccept(request.headers.get("accept")),
  );
}

async function crewCvMediaDenied(
  request: NextRequest,
  crew: NonNullable<Awaited<ReturnType<typeof loadCrewCvContext>>>,
) {
  const clients = await authenticatedEmployerClients(request);
  if ("error" in clients) return mediaError(clients.status);

  const access = await canViewCrewCv({
    serviceClient: clients.serviceClient,
    viewer: clients.user,
    crew: {
      profileId: String(crew.profile.id || ""),
      userId: String(crew.profile.user_id || ""),
    },
  });
  if (access.allowed) return null;
  if (access.action === "unavailable") return mediaError(503);
  return mediaError(access.action === "signup" ? 401 : 403);
}

function parseMediaRequest(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  if (
    Array.from(searchParams.keys()).some(
      (key) => key !== "kind" && key !== "slot" && key !== "id",
    )
  ) {
    return null;
  }
  const kinds = searchParams.getAll("kind");
  const slots = searchParams.getAll("slot");
  const ids = searchParams.getAll("id");
  if (
    kinds.length !== 1 ||
    (kinds[0] === "avatar" && (slots.length > 0 || ids.length > 0))
  ) {
    return null;
  }

  if (kinds[0] === "avatar") {
    return { kind: "avatar" as const, slot: null, id: "" };
  }
  if (kinds[0] === "gallery") {
    if (
      slots.length !== 1 ||
      ids.length > 0 ||
      !/^[0-3]$/.test(slots[0])
    ) {
      return null;
    }
    return { kind: "gallery" as const, slot: Number(slots[0]), id: "" };
  }

  if (
    (kinds[0] === "experience" || kinds[0] === "portfolio") &&
    slots.length === 0 &&
    ids.length === 1 &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      ids[0],
    )
  ) {
    return {
      kind: kinds[0] as "experience" | "portfolio",
      slot: null,
      id: ids[0].toLowerCase(),
    };
  }

  return null;
}

async function proxyMedia(
  source: string,
  kind: "avatar" | "gallery",
  accept: string,
) {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    sourceTimeoutMilliseconds,
  );

  try {
    const transformedSource = transformedStorageSource(source, kind);
    const upstream = await fetchMediaSource(
      transformedSource,
      controller.signal,
      accept,
    );
    if (!upstream.ok || (upstream.status >= 300 && upstream.status < 400)) {
      noteFailure("find-crew", "photo_not_delivered", upstream);
      return mediaError(502);
    }

    const contentType = (upstream.headers.get("content-type") || "")
      .split(";", 1)[0]
      .trim()
      .toLowerCase();
    if (!safeRasterImageContentTypes.has(contentType)) return mediaError(415);

    const declaredLength = Number(upstream.headers.get("content-length") || 0);
    if (
      Number.isFinite(declaredLength) &&
      declaredLength > maximumSourceBytes
    ) {
      return mediaError(413);
    }

    const sourceBytes = await readLimitedBody(upstream, maximumSourceBytes);
    if (!hasExpectedRasterSignature(sourceBytes, contentType)) {
      throw new MediaFormatError();
    }
    const photoBytes = await withoutHiddenPhotoDetails(sourceBytes).catch(() => {
      throw new MediaFormatError();
    });

    return new Response(photoBytes, {
      status: 200,
      headers: {
        ...safeResponseHeaders,
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Length": String(photoBytes.byteLength),
        "Content-Type": contentType,
        Vary: "Accept",
      },
    });
  } catch (error) {
    if (error instanceof MediaSizeError) return mediaError(413);
    if (error instanceof MediaFormatError) return mediaError(415);
    noteFailure(
      "find-crew",
      "photo_not_delivered",
      controller.signal.aborted ? "It took too long." : error,
    );
    return mediaError(502);
  } finally {
    clearTimeout(timeout);
  }
}

function transformedStorageSource(
  source: string,
  kind: "avatar" | "gallery",
) {
  const transformed = new URL(source);
  if (!transformed.pathname.includes("/storage/v1/object/sign/")) {
    throw new MediaFormatError();
  }
  transformed.pathname = transformed.pathname.replace(
    "/storage/v1/object/sign/",
    "/storage/v1/render/image/sign/",
  );
  transformed.searchParams.set("width", kind === "avatar" ? "320" : "960");
  transformed.searchParams.set("height", kind === "avatar" ? "320" : "720");
  transformed.searchParams.set("resize", "cover");
  transformed.searchParams.set("quality", "82");
  return transformed.toString();
}

function fetchMediaSource(
  source: string,
  signal: AbortSignal,
  accept: string,
) {
  return fetch(source, {
    cache: "no-store",
    redirect: "manual",
    signal,
    headers: {
      Accept: accept,
    },
  });
}

function safeUpstreamAccept(value: string | null) {
  const accepted = [
    acceptsImageType(value, "image/avif") ? "image/avif" : "",
    acceptsImageType(value, "image/webp") ? "image/webp" : "",
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/*;q=0.8",
  ].filter(Boolean);
  return accepted.join(",");
}

function acceptsImageType(value: string | null, contentType: string) {
  return (value || "").split(",").some((entry) => {
    const [mediaRange, ...parameters] = entry
      .split(";")
      .map((part) => part.trim().toLowerCase());
    if (mediaRange !== contentType) return false;

    const qualityParameter = parameters.find((part) => part.startsWith("q="));
    if (!qualityParameter) return true;
    const quality = Number(qualityParameter.slice(2));
    return Number.isFinite(quality) && quality > 0;
  });
}

async function readLimitedBody(response: Response, limit: number) {
  if (!response.body) throw new MediaFormatError();

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => undefined);
      throw new MediaSizeError();
    }
    chunks.push(value);
  }

  if (size === 0) throw new MediaFormatError();
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function mediaError(status: number, retryAfterSeconds?: number) {
  return new Response("Media not found.", {
    status,
    headers: {
      ...safeResponseHeaders,
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Type": "text/plain; charset=utf-8",
      ...(retryAfterSeconds
        ? { "Retry-After": String(retryAfterSeconds) }
        : {}),
    },
  });
}

class MediaSizeError extends Error {}
class MediaFormatError extends Error {}
