import { NextRequest, NextResponse } from "next/server";
import { peopleToHide } from "../../lib/blockedPeopleServer";
import { listDiscoverableCrewPage } from "../../lib/findCrewData";
import { crewPersonalDetailsAccess } from "../../lib/crewPersonalDetailsServer";
import { hasPersonalCrewFilters } from "../../lib/crewSearch";
import { parseCrewSearchRequest } from "../../lib/crewSearchRequest";
import {
  apiFailure,
  authenticateMember,
  type MemberRequest,
} from "../../lib/memberRequestServer";
import { consumeRequestRateLimit } from "../../lib/requestRateLimitServer";
import { getClientIp } from "../../lib/turnstileServer";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const parsed = parseCrewSearchRequest(searchParams);
  if (!parsed.ok) {
    return directoryResponse(
      { ok: false, error: "Invalid crew directory request." },
      400,
    );
  }

  const clientIp = getClientIp(request) || "unknown";
  const rateLimit = consumeRequestRateLimit(
    `find-crew-page:${clientIp}`,
    120,
    10 * 60 * 1_000,
  );
  if (!rateLimit.allowed) {
    return directoryResponse(
      { ok: false, error: "Too many directory requests." },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  const personalFilters = hasPersonalCrewFilters(parsed.filters);
  const member =
    personalFilters || request.headers.has("authorization")
      ? await authenticateMember(request)
      : null;
  if (personalFilters && member) {
    const refusal =
      "response" in member
        ? member.response
        : await refusePersonalFilters(member);
    if (refusal) return refusal;
  }

  try {
    const page = await listDiscoverableCrewPage(parsed.cursor, parsed.filters, {
      personalFilters,
      hiddenPeople: await peopleToHide(member, "crew"),
    });
    return directoryResponse({ ok: true, ...page });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "find_crew_cursor_invalid") {
      return directoryResponse(
        { ok: false, error: "Invalid crew directory cursor." },
        400,
      );
    }
    console.error("Find Crew page request failed", {
      code: code.startsWith("find_crew_") ? code : "find_crew_unknown",
    });
    return directoryResponse(
      { ok: false, error: "Crew profiles could not be loaded." },
      503,
    );
  }
}

// Filtering by a personal detail reveals it, so it needs the same permission.
async function refusePersonalFilters(member: MemberRequest) {
  const access = await crewPersonalDetailsAccess(member.service, member.user);
  if (access === "allowed") return null;
  return access === "denied"
    ? apiFailure(
        "Personal filters are for captain and yacht accounts.",
        403,
        "hiring_account_required",
      )
    : apiFailure("Your account role could not be verified.", 503);
}

function directoryResponse(
  body: object,
  status = 200,
  extraHeaders?: HeadersInit,
) {
  const headers = new Headers(extraHeaders);
  headers.set("Cache-Control", "no-store, max-age=0");
  headers.set("X-Content-Type-Options", "nosniff");
  return NextResponse.json(body, { status, headers });
}
