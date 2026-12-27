import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { listDiscoverableCrewCards } from "./findCrewData";
import {
  closedJobAvailability,
  type JobApplicationJobAvailability,
} from "./jobApplications";
import type { JobClosureReason } from "./jobPosts";
import {
  currentPublicJobPostIds,
  publicJobCardFromRow,
  publicJobCardServiceSelect,
} from "./jobPostsServer";
import { apiFailure } from "./memberRequestServer";
import type { SavedCrewList, SavedJob } from "./savedLists";

const lists = {
  jobs: { table: "saved_job_posts", item: "job_post_id" },
  crew: { table: "saved_crew_profiles", item: "crew_profile_id" },
} as const;

/** Adds one entry; saving the same one twice changes nothing. */
export async function saveToList(
  service: SupabaseClient,
  list: keyof typeof lists,
  userId: string,
  itemId: string,
) {
  const { table, item } = lists[list];
  const { error } = await service
    .from(table)
    .upsert(
      { user_id: userId, [item]: itemId },
      { onConflict: `user_id,${item}`, ignoreDuplicates: true },
    );
  if (!error) return null;
  if (error.code === "54000") {
    return apiFailure(
      "Your saved list is full. Remove an entry first.",
      409,
      "list_full",
    );
  }
  return savedListFailure("save_failed", error);
}

export async function removeFromList(
  service: SupabaseClient,
  list: keyof typeof lists,
  userId: string,
  itemId: string,
) {
  const { table, item } = lists[list];
  const { error } = await service
    .from(table)
    .delete()
    .eq("user_id", userId)
    .eq(item, itemId);
  return error ? savedListFailure("remove_failed", error) : null;
}

/** The saved job posts, last saved first. Closed ones stay on the list. */
export async function loadSavedJobs(
  service: SupabaseClient,
  userId: string,
): Promise<SavedJob[]> {
  const { data, error } = await service
    .from("saved_job_posts")
    .select(
      `created_at,job:job_posts(${publicJobCardServiceSelect},status,closes_at,closure_reason)`,
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const rows = (data as unknown as Array<{ job: SavedJobRow | null }>).flatMap(
    ({ job }) => job ?? [],
  );
  const online = rows.filter((row) => row.status === "published");
  const visible = await currentPublicJobPostIds(service, online);
  if (!visible.ok) throw new Error(visible.error);

  return rows.flatMap((row) => {
    const job = publicJobCardFromRow(row);
    return job
      ? { job, availability: savedJobAvailability(row, visible.jobPostIds) }
      : [];
  });
}

/** The saved crew who are in the directory now, last saved first. */
export async function loadSavedCrew(
  service: SupabaseClient,
  userId: string,
): Promise<SavedCrewList> {
  const { data, error } = await service
    .from("saved_crew_profiles")
    .select("crew_profile_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  if (!data.length) return { crew: [], hidden: 0 };

  const crew = await listDiscoverableCrewCards(
    data.map((row) => String(row.crew_profile_id)),
  );
  return { crew, hidden: data.length - crew.length };
}

type SavedJobRow = {
  id: string;
  status: string;
  closes_at: string | null;
  closure_reason: JobClosureReason | null;
};

function savedJobAvailability(
  row: SavedJobRow,
  visibleIds: Set<string>,
): JobApplicationJobAvailability {
  if (row.closure_reason) return closedJobAvailability(row.closure_reason);
  if (row.status !== "published" || !row.closes_at) return "unavailable";
  if (Date.parse(row.closes_at) <= Date.now()) return "expired";
  return visibleIds.has(row.id) ? "active" : "unavailable";
}

export function savedListFailure(
  event: "load_failed" | "save_failed" | "remove_failed",
  error: unknown,
) {
  const code = (error as { code?: unknown } | null)?.code;
  console.error("[saved-lists]", {
    event,
    code: typeof code === "string" ? code : "unknown",
  });
  return apiFailure(
    event === "load_failed"
      ? "Your saved list could not be loaded. Please try again."
      : "Your saved list could not be updated. Please try again.",
    500,
  );
}
