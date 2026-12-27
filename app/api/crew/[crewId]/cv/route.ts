import type { NextRequest } from "next/server";
import {
  canViewCrewCv,
  crewCvReleasesDateOfBirth,
} from "../../../../lib/crewCvAccessServer";
import {
  loadCrewCvDocument,
  loadCrewPortalGallery,
} from "../../../../lib/crewCvDataServer";
import { authenticatedEmployerClients } from "../../../../lib/employerAccessServer";
import { isCrewVisibleInDirectory } from "../../../../lib/crewDiscovery";
import { loadCrewCvContext } from "../../../../lib/findCrewData";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { consumeRequestRateLimit } from "../../../../lib/requestRateLimitServer";
import { getClientIp } from "../../../../lib/turnstileServer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ crewId: string }>;
};

const views = new Set(["access", "cv", "gallery"]);

// Full Crew Portal / CV data is only sent after a verified Bearer session
// passes canViewCrewCv. Every response is private and never cached.
export async function GET(request: NextRequest, context: RouteContext) {
  const rateLimit = consumeRequestRateLimit(
    `crew-cv:${getClientIp(request) || "unknown"}`,
    90,
    60_000,
  );
  if (!rateLimit.allowed) {
    return privateNextResponse.json(
      { ok: false, error: "Too many requests." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  const searchParams = new URL(request.url).searchParams;
  const view = searchParams.get("view") || "";
  if (
    !views.has(view) ||
    Array.from(searchParams.keys()).some((key) => key !== "view") ||
    searchParams.getAll("view").length !== 1
  ) {
    return privateNextResponse.json(
      { ok: false, error: "Invalid request." },
      { status: 400 },
    );
  }

  const clients = await authenticatedEmployerClients(request);
  if ("error" in clients) {
    return privateNextResponse.json(
      {
        ok: false,
        error: clients.error,
        ...(clients.status === 401 ? { access: "signup" } : {}),
      },
      { status: clients.status },
    );
  }

  const { crewId } = await context.params;
  let crew: Awaited<ReturnType<typeof loadCrewCvContext>> = null;
  try {
    crew = await loadCrewCvContext(crewId);
  } catch (error) {
    console.error(
      "Crew CV profile could not be loaded",
      error instanceof Error ? error.message.slice(0, 240) : "Unknown error",
    );
    return unavailable();
  }
  if (!crew) return notFound();

  const access = await canViewCrewCv({
    serviceClient: clients.serviceClient,
    viewer: clients.user,
    crew: {
      profileId: String(crew.profile.id || ""),
      userId: String(crew.profile.user_id || ""),
    },
  });
  if (!access.allowed) {
    if (access.action === "unavailable") return unavailable();
    // A member who left the directory stays unknown to everyone else.
    if (!isCrewVisibleInDirectory(crew.discovery)) return notFound();
    return privateNextResponse.json(
      {
        ok: false,
        access: access.action,
        error: "Full Crew CV access is not available for this account.",
      },
      { status: access.action === "signup" ? 401 : 403 },
    );
  }

  if (view === "access") {
    return privateNextResponse.json({ ok: true, access: "allowed" });
  }

  try {
    const data =
      view === "cv"
        ? await loadCrewCvDocument(crew, {
            dateOfBirth: crewCvReleasesDateOfBirth(access),
          })
        : await loadCrewPortalGallery(crew);
    if (!data) return unavailable();
    return privateNextResponse.json({ ok: true, access: "allowed", data });
  } catch (error) {
    console.error(
      "Crew CV could not be loaded",
      error instanceof Error ? error.message.slice(0, 240) : "Unknown error",
    );
    return unavailable();
  }
}

function notFound() {
  return privateNextResponse.json(
    { ok: false, error: "Crew CV not found." },
    { status: 404 },
  );
}

function unavailable() {
  return privateNextResponse.json(
    { ok: false, error: "Crew CV is temporarily unavailable." },
    { status: 503 },
  );
}
