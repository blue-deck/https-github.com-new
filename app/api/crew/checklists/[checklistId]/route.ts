import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import { loadCompleteChecklists } from "../../../../lib/checklistsServer";
import {
  changeOwnChecklist,
  checklistNotFound,
} from "../../../../lib/crewChecklistsServer";
import { loadOwnChecklistScope } from "../../../../lib/crewWorkspaceServer";
import { deliverSoon } from "../../../../lib/deliveriesServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { logYachtFailure } from "../../../../lib/yachtAccessServer";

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

/** Hands a checklist back to the captain once every task is done. */
export async function PATCH(request: Request, context: RouteContext) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const checklistId = (await context.params).checklistId.trim().toLowerCase();
  if (!isCanonicalUuid(checklistId)) return checklistNotFound();
  const limited = memberRateLimit(`crew:finish:${user.id}`, 60, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 1024);
  if ("response" in body) return body.response;
  if (body.value.action !== "complete") {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }

  const answer = await changeOwnChecklist(
    service,
    "bluedeck_finish_checklist",
    { p_actor_user_id: user.id, p_checklist_id: checklistId },
  );
  if ("response" in answer) return answer.response;
  deliverSoon(service);
  return privateNextResponse.json({ ok: true });
}
