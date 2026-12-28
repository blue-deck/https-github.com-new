import { crewPersonalDetailsAccess } from "../../../../lib/crewPersonalDetailsServer";
import { loadDiscoverableCrewPersonalDetails } from "../../../../lib/findCrewData";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { noteFailure } from "../../../../lib/siteErrorsServer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ crewId: string }> };

/** Height, weight, marital status and similar details, for hiring accounts. */
export async function GET(request: Request, context: RouteContext) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;

  const limited = memberRateLimit(
    `crew-personal-details:${member.user.id}`,
    120,
    10 * 60_000,
  );
  if (limited) return limited;

  const access = await crewPersonalDetailsAccess(member.service, member.user);
  if (access === "unavailable") {
    return apiFailure("Your account role could not be verified.", 503);
  }
  if (access === "denied") {
    return apiFailure(
      "These details are shown only to captain and yacht accounts.",
      403,
      "hiring_account_required",
    );
  }

  const { crewId } = await context.params;
  try {
    const details = await loadDiscoverableCrewPersonalDetails(crewId);
    return details
      ? privateNextResponse.json({ ok: true, details })
      : apiFailure("Crew profile not found.", 404);
  } catch (error) {
    noteFailure("crew-personal-details", "details_not_loaded", error);
    return apiFailure("Crew details could not be loaded.", 503);
  }
}
