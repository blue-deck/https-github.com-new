import type { SupabaseClient } from "@supabase/supabase-js";
import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import {
  checklistFrequencyValues,
  isCalendarDay,
  maximumChecklistNoteLength,
  maximumChecklistTaskLength,
  maximumChecklistTasks,
  maximumChecklistTitleLength,
  type YachtChecklists,
} from "../../../../lib/checklists";
import {
  countFinishedChecklists,
  loadCompleteChecklists,
  loadFinishedChecklists,
  loadOpenChecklists,
  loadRepeatingChecklists,
  requestedChecklistIds,
  type ChecklistScope,
} from "../../../../lib/checklistsServer";
import { deliverSoon } from "../../../../lib/deliveriesServer";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { checklistTaskCategories } from "../../../../lib/yachtOperations";
import {
  authenticateYachtMember,
  authenticateYachtOwner,
  logYachtFailure,
} from "../../../../lib/yachtAccessServer";

type RouteContext = { params: Promise<{ id: string }> };

// 200 tasks of 500 characters with their photo paths, in any language.
const maximumChecklistRequestBytes = 1024 * 1024;

/**
 * The open and repeating checklists of the yacht; the crew sees the own ones.
 * With ?finished=1 the finished ones, and with ?ids= a few with everything
 * that a PDF needs.
 */
export async function GET(request: Request, context: RouteContext) {
  const member = await authenticateYachtMember(
    request,
    (await context.params).id,
  );
  if ("response" in member) return member.response;
  const { service, user, yacht } = member;
  const isCaptain = member.place === "captain";

  const scope: ChecklistScope = {
    yachtIds: [yacht.id],
    assigneeId: isCaptain ? undefined : member.profileId,
  };
  const ids = requestedChecklistIds(request);
  if (!ids) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  try {
    if (ids.length) {
      const limited = memberRateLimit(
        `checklists:complete:${user.id}`,
        120,
        600_000,
      );
      if (limited) return limited;
      return privateNextResponse.json({
        ok: true,
        checklists: await loadCompleteChecklists(service, scope, ids),
      });
    }
    if (new URL(request.url).searchParams.get("finished") === "1") {
      return privateNextResponse.json({
        ok: true,
        checklists: await loadFinishedChecklists(service, scope),
      });
    }
    const [open, repeating, finished] = await Promise.all([
      loadOpenChecklists(service, scope),
      isCaptain ? loadRepeatingChecklists(service, yacht.id) : [],
      countFinishedChecklists(service, scope),
    ]);
    const checklists: YachtChecklists = {
      yacht: { id: yacht.id, name: yacht.name || "" },
      isCaptain,
      open,
      repeating,
      finished,
    };
    return privateNextResponse.json({ ok: true, ...checklists });
  } catch (error) {
    logYachtFailure("checklists_load_failed", error, yacht.id);
    return apiFailure(
      "The checklists could not be loaded. Please try again.",
      500,
    );
  }
}

/** Creates a checklist with all its tasks, or nothing at all. */
export async function POST(request: Request, context: RouteContext) {
  const owner = await authenticateYachtOwner(
    request,
    (await context.params).id,
  );
  if ("response" in owner) return owner.response;
  const { service, user, yacht } = owner;

  const limited = memberRateLimit(`checklist:create:${user.id}`, 60, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(request, maximumChecklistRequestBytes);
  if ("response" in body) return body.response;
  const checklist = readNewChecklist(body.value);
  if ("problem" in checklist) {
    return apiFailure(checklist.problem, 400, checklist.code);
  }

  const assignee = await service
    .from("yacht_crew_memberships")
    .select("id")
    .eq("yacht_id", yacht.id)
    .eq("crew_profile_id", checklist.assigneeId)
    .eq("status", "active")
    .limit(1);
  if (assignee.error) {
    logYachtFailure("checklist_assignee_failed", assignee.error, yacht.id);
    return apiFailure("The checklist could not be saved.", 500);
  }
  if (!assignee.data?.length) {
    return apiFailure(
      "This person is no longer on board.",
      409,
      "assignee_left",
    );
  }

  // The database checks the captain, the assignee and the photos once more.
  const { data, error } = await service.rpc("bluedeck_create_checklist", {
    p_actor_user_id: user.id,
    p_checklist: {
      yacht_id: yacht.id,
      title: checklist.title,
      department: checklist.category.department,
      checklist_type: checklist.category.type,
      assigned_to: checklist.assigneeId,
      due_date: checklist.dueDate,
      recurrence_enabled: checklist.frequency !== "one-time",
      recurrence_time_zone: checklist.timeZone,
      items: {
        frequency: checklist.frequency,
        captain_note: checklist.note,
        source_template: "manual",
        tasks: checklist.tasks.map((task) => task.text),
      },
    },
    p_tasks: checklist.tasks,
  });
  if (error) {
    // The answer to an earlier attempt may have been lost on its way.
    if (error.code === "23505" || error.code === "54000") {
      const sent = await sentEarlier(service, yacht.id, checklist);
      if (sent) return sent;
    }
    if (error.code === "54000") {
      return error.message.includes("at most 5000")
        ? apiFailure(
            "This yacht has reached 5,000 stored checklists. Please contact BlueDeck.",
            409,
            "storage_limit",
          )
        : apiFailure(
            "This yacht already has 250 open checklists. Finish or delete some first.",
            409,
            "open_limit",
          );
    }
    if (error.code === "23505" && checklist.frequency !== "one-time") {
      return apiFailure(
        "This person already has a repeating checklist with this name. Give it another name.",
        409,
        "already_repeating",
      );
    }
    logYachtFailure("checklist_create_failed", error, yacht.id);
    return error.code === "42501" || error.code?.startsWith("22")
      ? apiFailure(
          "The checklist could not be saved. Reload the page and try again.",
          409,
          "not_accepted",
        )
      : apiFailure("The checklist could not be saved. Please try again.", 500);
  }
  deliverSoon(service);
  return privateNextResponse.json(
    { ok: true, checklistId: data },
    { status: 201 },
  );
}

/** Tasks keep their ids when a checklist is sent again. */
async function sentEarlier(
  service: SupabaseClient,
  yachtId: string,
  checklist: NewChecklist,
) {
  const task = await service
    .from("yacht_checklist_items")
    .select("checklist_id")
    .eq("id", checklist.tasks[0].id)
    .maybeSingle();
  if (task.error || !task.data) return null;
  const [saved] = await loadCompleteChecklists(
    service,
    { yachtIds: [yachtId] },
    [task.data.checklist_id as string],
  );
  if (!saved) return null;

  const texts = new Map(saved.tasks.map((item) => [item.id, item.text]));
  const unchanged =
    saved.title === checklist.title &&
    saved.department === checklist.category.department &&
    saved.assigneeId === checklist.assigneeId &&
    saved.dueDate === checklist.dueDate &&
    saved.frequency === checklist.frequency &&
    saved.captainNote === checklist.note &&
    texts.size === checklist.tasks.length &&
    checklist.tasks.every((item) => texts.get(item.id) === item.text);
  return unchanged
    ? privateNextResponse.json({ ok: true, checklistId: saved.id })
    : apiFailure(
        "This checklist was already sent before you changed it. You find it in the list.",
        409,
        "already_sent",
      );
}

type NewChecklist = {
  title: string;
  category: (typeof checklistTaskCategories)[number];
  assigneeId: string;
  dueDate: string | null;
  frequency: (typeof checklistFrequencyValues)[number];
  timeZone: string;
  note: string;
  tasks: Array<{ id: string; text: string; before_photo: string }>;
};

function readNewChecklist(
  value: Record<string, unknown>,
): NewChecklist | { problem: string; code: string } {
  const category = checklistTaskCategories.find(
    (item) => item.id === value.category,
  );
  if (!category) {
    return { problem: "Choose a department.", code: "invalid_category" };
  }
  const title = text(value.title) || `${category.label} Checklist`;
  if (title.length > maximumChecklistTitleLength) {
    return { problem: "Use a shorter name.", code: "invalid_title" };
  }
  const assigneeId = text(value.assigneeId).toLowerCase();
  if (!isCanonicalUuid(assigneeId)) {
    return { problem: "Choose a crew member.", code: "invalid_assignee" };
  }
  const frequency = checklistFrequencyValues.find(
    (item) => item === value.frequency,
  );
  if (!frequency) {
    return { problem: "Choose how often it repeats.", code: "invalid_repeat" };
  }
  const dueDate = value.dueDate === null ? null : text(value.dueDate);
  if (
    (dueDate !== null && !isCalendarDay(dueDate)) ||
    (dueDate === null && frequency !== "one-time")
  ) {
    return { problem: "Choose a valid due date.", code: "invalid_due_date" };
  }
  const note = text(value.note);
  if (note.length > maximumChecklistNoteLength) {
    return { problem: "Use a shorter note.", code: "invalid_note" };
  }

  const rows = Array.isArray(value.tasks) ? value.tasks : [];
  const tasks = rows.map((row) => {
    const task = isRecord(row) ? row : {};
    return {
      id: text(task.id).toLowerCase(),
      text: text(task.text),
      before_photo: text(task.beforePhotoPath),
    };
  });
  if (
    !tasks.length ||
    tasks.length > maximumChecklistTasks ||
    tasks.some(
      (task) =>
        !isCanonicalUuid(task.id) ||
        !task.text ||
        task.text.length > maximumChecklistTaskLength ||
        task.before_photo.length > 1024,
    ) ||
    new Set(tasks.map((task) => task.id)).size !== tasks.length
  ) {
    return {
      problem: "Add between 1 and 200 tasks with a short text each.",
      code: "invalid_tasks",
    };
  }

  return {
    title,
    category,
    assigneeId,
    dueDate,
    frequency,
    timeZone: validTimeZone(text(value.timeZone)),
    note,
    tasks,
  };
}

function validTimeZone(value: string) {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions()
      .timeZone;
  } catch {
    return "UTC";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
