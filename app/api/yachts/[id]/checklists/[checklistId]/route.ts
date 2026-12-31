import { after } from "next/server";
import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import {
  isCalendarDay,
  maximumReturnNoteLength,
} from "../../../../../lib/checklists";
import { loadCompleteChecklists } from "../../../../../lib/checklistsServer";
import { deliverSoon } from "../../../../../lib/deliveriesServer";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";
import { drainStorageDeletions } from "../../../../../lib/storageDeletionServer";
import {
  authenticateYachtOwner,
  logYachtFailure,
} from "../../../../../lib/yachtAccessServer";

type RouteContext = {
  params: Promise<{ id: string; checklistId: string }>;
};

/** One checklist with its photos. */
export async function GET(request: Request, context: RouteContext) {
  const params = await context.params;
  const owner = await authenticateYachtOwner(request, params.id);
  if ("response" in owner) return owner.response;
  const { service, yacht } = owner;
  const checklistId = params.checklistId.trim().toLowerCase();
  if (!isCanonicalUuid(checklistId)) return checklistNotFound();

  try {
    const [checklist] = await loadCompleteChecklists(
      service,
      { yachtIds: [yacht.id] },
      [checklistId],
    );
    return checklist
      ? privateNextResponse.json({ ok: true, checklist })
      : checklistNotFound();
  } catch (error) {
    logYachtFailure("checklist_load_failed", error, yacht.id);
    return apiFailure(
      "The checklist could not be loaded. Please try again.",
      500,
    );
  }
}

/** A new due date, the end of a series, or tasks that must be done again. */
export async function PATCH(request: Request, context: RouteContext) {
  const params = await context.params;
  const owner = await authenticateYachtOwner(request, params.id);
  if ("response" in owner) return owner.response;

  const body = await readMemberJson(request, 32 * 1024);
  if ("response" in body) return body.response;
  const { action, dueDate, taskIds, note } = body.value;
  if (
    action !== "set_due_date" &&
    action !== "stop_repeating" &&
    action !== "send_back"
  ) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  if (
    action === "set_due_date" &&
    dueDate !== null &&
    !isCalendarDay(dueDate)
  ) {
    return apiFailure("Choose a valid due date.", 400, "invalid_due_date");
  }
  const tasks = Array.isArray(taskIds) ? taskIds : [];
  if (action === "send_back" && !tasks.every(isTaskId)) {
    return apiFailure("Choose the tasks to redo.", 400, "invalid_tasks");
  }
  const returnNote = typeof note === "string" ? note.trim() : "";
  if (returnNote.length > maximumReturnNoteLength) {
    return apiFailure("Use a shorter note.", 400, "invalid_note");
  }

  return changeChecklist(owner, params.checklistId, {
    p_action: action,
    p_due_date: action === "set_due_date" ? dueDate : null,
    p_task_ids: action === "send_back" ? tasks : null,
    p_note: action === "send_back" ? returnNote : null,
  });
}

/** Deletes a checklist together with its photos. */
export async function DELETE(request: Request, context: RouteContext) {
  const params = await context.params;
  const owner = await authenticateYachtOwner(request, params.id);
  if ("response" in owner) return owner.response;

  const response = await changeChecklist(owner, params.checklistId, {
    p_action: "delete",
  });
  if (response.ok) {
    after(async () => {
      try {
        await drainStorageDeletions(owner.service, Date.now() + 15_000);
      } catch (error) {
        logYachtFailure("checklist_files_pending", error, owner.yacht.id);
      }
    });
  }
  return response;
}

type YachtOwner = Exclude<
  Awaited<ReturnType<typeof authenticateYachtOwner>>,
  { response: Response }
>;

async function changeChecklist(
  owner: YachtOwner,
  rawChecklistId: string,
  change: Record<string, unknown>,
) {
  const { service, user, yacht } = owner;
  const checklistId = rawChecklistId.trim().toLowerCase();
  if (!isCanonicalUuid(checklistId)) return checklistNotFound();
  const limited = memberRateLimit(`checklist:change:${user.id}`, 120, 600_000);
  if (limited) return limited;

  // The database checks the captain again, but not which yacht is open.
  const checklist = await service
    .from("yacht_checklists")
    .select("id")
    .eq("id", checklistId)
    .eq("yacht_id", yacht.id)
    .maybeSingle();
  if (!checklist.error && !checklist.data) return checklistNotFound();

  const { data, error } = checklist.error
    ? checklist
    : await service.rpc("bluedeck_change_checklist", {
        p_actor_user_id: user.id,
        p_checklist_id: checklistId,
        ...change,
      });
  if (error) {
    logYachtFailure("checklist_change_failed", error, yacht.id);
    return apiFailure(
      "The checklist could not be changed. Please try again.",
      500,
    );
  }
  const result = data as { ok?: boolean; reason?: string } | null;
  if (result?.ok !== true) return refusal(result?.reason || "");
  deliverSoon(service);
  return privateNextResponse.json({ ok: true });
}

function refusal(reason: string) {
  const messages: Record<string, string> = {
    not_open: "This checklist is already completed.",
    repeating: "The due date of a repeating checklist sets itself.",
    not_completed: "This checklist has not been completed yet.",
    too_old: "Checklists completed more than 30 days ago cannot be sent back.",
    assignee_left: "This person is no longer on board.",
    invalid_tasks: "Choose the tasks to redo.",
    open_limit:
      "This yacht already has 250 open checklists. Finish or delete some first.",
  };
  return messages[reason]
    ? apiFailure(messages[reason], 409, reason)
    : checklistNotFound();
}

function isTaskId(value: unknown) {
  return typeof value === "string" && isCanonicalUuid(value);
}

function checklistNotFound() {
  return apiFailure(
    "This checklist no longer exists.",
    404,
    "checklist_not_found",
  );
}
