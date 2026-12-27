import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import { loadCompleteChecklists } from "../../../../lib/checklistsServer";
import { loadOwnChecklistScope } from "../../../../lib/crewWorkspaceServer";
import {
  apiFailure,
  authenticateMember,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { logYachtFailure } from "../../../../lib/yachtOwnerServer";

type RouteContext = { params: Promise<{ checklistId: string }> };

/** One checklist of the signed-in crew member, with its photos. */
export async function GET(request: Request, context: RouteContext) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const checklistId = (await context.params).checklistId.trim().toLowerCase();
  if (!isCanonicalUuid(checklistId)) return checklistNotFound();

  try {
    const [checklist] = await loadCompleteChecklists(
      service,
      await loadOwnChecklistScope(service, user.id),
      [checklistId],
    );
    return checklist
      ? privateNextResponse.json({ ok: true, checklist })
      : checklistNotFound();
  } catch (error) {
    logYachtFailure("crew_checklist_failed", error);
    return apiFailure(
      "The checklist could not be loaded. Please try again.",
      500,
    );
  }
}

function checklistNotFound() {
  return apiFailure(
    "This checklist no longer exists.",
    404,
    "checklist_not_found",
  );
}
