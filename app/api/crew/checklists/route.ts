import {
  loadCompleteChecklists,
  loadFinishedChecklists,
  requestedChecklistIds,
} from "../../../lib/checklistsServer";
import { loadOwnChecklistScope } from "../../../lib/crewWorkspaceServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { logYachtFailure } from "../../../lib/yachtAccessServer";

/**
 * Everything the crew member finished on their yachts, or with ?ids= a few
 * checklists with everything that a PDF needs.
 */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const ids = requestedChecklistIds(request);
  if (!ids) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  const limited = memberRateLimit(`crew:checklists:${user.id}`, 240, 600_000);
  if (limited) return limited;

  try {
    const scope = await loadOwnChecklistScope(service, user.id);
    return privateNextResponse.json({
      ok: true,
      checklists: ids.length
        ? await loadCompleteChecklists(service, scope, ids)
        : await loadFinishedChecklists(service, scope),
    });
  } catch (error) {
    logYachtFailure("crew_checklists_failed", error);
    return apiFailure(
      "The checklists could not be loaded. Please try again.",
      500,
    );
  }
}
