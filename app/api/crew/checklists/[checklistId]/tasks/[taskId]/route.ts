import { after } from "next/server";
import { isCanonicalUuid } from "../../../../../../lib/activeBearerClaims";
import {
  changeOwnChecklist,
  checklistNotFound,
} from "../../../../../../lib/crewChecklistsServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../../lib/privateApiResponse";
import { drainStorageDeletions } from "../../../../../../lib/storageDeletionServer";
import { logYachtFailure } from "../../../../../../lib/yachtAccessServer";

type RouteContext = {
  params: Promise<{ checklistId: string; taskId: string }>;
};

/**
 * A crew member ticks a task, or shows how it looks now. The photo itself has
 * been stored before; here the task gets to know its place.
 */
export async function PATCH(request: Request, context: RouteContext) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const params = await context.params;
  const checklistId = params.checklistId.trim().toLowerCase();
  const taskId = params.taskId.trim().toLowerCase();
  if (!isCanonicalUuid(checklistId) || !isCanonicalUuid(taskId)) {
    return checklistNotFound();
  }
  // A checklist has up to 200 tasks, and they are ticked quickly.
  const limited = memberRateLimit(`crew:tasks:${user.id}`, 600, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 4096);
  if ("response" in body) return body.response;

  const task = {
    p_actor_user_id: user.id,
    p_checklist_id: checklistId,
    p_task_id: taskId,
  };
  const { completed, photoPath } = body.value;
  if (typeof completed === "boolean" && photoPath === undefined) {
    const answer = await changeOwnChecklist<{ completedAt: string | null }>(
      service,
      "bluedeck_tick_checklist_task",
      { ...task, p_completed: completed },
    );
    return "response" in answer
      ? answer.response
      : privateNextResponse.json({
          ok: true,
          completedAt: answer.result.completedAt,
        });
  }
  if (typeof photoPath === "string" && completed === undefined) {
    const answer = await changeOwnChecklist(
      service,
      "bluedeck_set_checklist_task_photo",
      { ...task, p_photo_path: photoPath },
    );
    if ("response" in answer) return answer.response;
    after(async () => {
      try {
        // The photo it replaces.
        await drainStorageDeletions(service, Date.now() + 15_000);
      } catch (error) {
        logYachtFailure("task_photo_pending", error);
      }
    });
    return privateNextResponse.json({ ok: true });
  }
  return apiFailure("The request is not valid.", 400, "invalid_request");
}
