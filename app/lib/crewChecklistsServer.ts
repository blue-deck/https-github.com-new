import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { apiFailure } from "./memberRequestServer";
import { logYachtFailure } from "./yachtAccessServer";

const refusals: Record<string, string> = {
  not_open: "This checklist is already completed.",
  tasks_left: "Some tasks are still open.",
  too_late:
    "Photos can be changed for 24 hours after a checklist is completed.",
  file_missing: "The photo could not be saved. Please choose it again.",
};

/**
 * Changes a checklist somebody was given. The database checks whose it is,
 * whether this person is still on board, and what is still possible.
 */
export async function changeOwnChecklist<Result = unknown>(
  service: SupabaseClient,
  change:
    | "bluedeck_finish_checklist"
    | "bluedeck_set_checklist_task_photo"
    | "bluedeck_tick_checklist_task",
  details: Record<string, unknown>,
): Promise<{ result: Result } | { response: Response }> {
  const { data, error } = await service.rpc(change, details);
  if (error) {
    logYachtFailure(`${change}_failed`, error);
    return {
      response: apiFailure(
        "The checklist could not be changed. Please try again.",
        500,
      ),
    };
  }
  const { ok, reason } = (data || {}) as { ok?: boolean; reason?: string };
  if (ok === true) return { result: data as Result };
  return {
    response:
      reason && refusals[reason]
        ? apiFailure(refusals[reason], 409, reason)
        : checklistNotFound(),
  };
}

export function checklistNotFound() {
  return apiFailure(
    "This checklist no longer exists.",
    404,
    "checklist_not_found",
  );
}
