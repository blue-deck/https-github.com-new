import { loadCrewWorkspace } from "../../../lib/crewWorkspaceServer";
import {
  apiFailure,
  authenticateMember,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { logYachtFailure } from "../../../lib/yachtAccessServer";

/** Invitations, yachts and checklists of the signed-in crew member. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;

  try {
    return privateNextResponse.json({
      ok: true,
      workspace: await loadCrewWorkspace(member.service, member.user.id),
    });
  } catch (error) {
    logYachtFailure("crew_workspace_failed", error);
    return apiFailure("Your tasks could not be loaded. Please try again.", 500);
  }
}
