import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isCanonicalUuid } from "./activeBearerClaims";
import type { EmployerJobPost } from "./jobPosts";
import {
  employerJobPostFromRow,
  employerJobPostSelect,
  type jobPostMutationColumns,
  logJobPostError,
} from "./jobPostsServer";
import { apiFailure, refusedWordsFailure } from "./memberRequestServer";
import { hasRefusedWords } from "./refusedWords";

/** A job post of this account, or null. Throws when it cannot be read. */
export async function loadOwnJobPost(
  service: SupabaseClient,
  userId: string,
  jobPostId: string,
): Promise<EmployerJobPost | null> {
  const { data, error } = await service
    .from("job_posts")
    .select(employerJobPostSelect)
    .eq("id", jobPostId)
    .eq("created_by", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const job = employerJobPostFromRow(data);
  if (!job) throw new Error("The stored job post is not readable.");
  return job;
}

/**
 * Adds a job post under the id the browser chose. When that post is already
 * there, because the answer to the first request got lost, it comes back as
 * `earlier` and nothing is added.
 */
export async function addJobPost(
  service: SupabaseClient,
  userId: string,
  jobPostId: string,
  columns: ReturnType<typeof jobPostMutationColumns>,
) {
  const earlier = await loadOwnJobPost(service, userId, jobPostId);
  if (earlier) return { earlier };

  const { data, error } = await service
    .from("job_posts")
    .insert({
      id: jobPostId,
      created_by: userId,
      updated_by: userId,
      ...columns,
    })
    .select(employerJobPostSelect)
    .single();
  if (error?.code === "23505") {
    // The same request twice at the same moment.
    const other = await loadOwnJobPost(service, userId, jobPostId);
    if (other) return { earlier: other };
  }
  return { data, error };
}

/** The id a browser chose for a new post; older pages do not send one. */
export function newJobPostId(value: unknown) {
  if (value === undefined) return crypto.randomUUID();
  const id = typeof value === "string" ? value.toLowerCase() : "";
  return isCanonicalUuid(id) ? id : null;
}

export function jobPostNotFound() {
  return apiFailure("Job post not found.", 404, "job_not_found");
}

/** The answer for a change of a job post that the database refused. */
export function jobPostChangeFailure(
  error: { code?: string; message?: string },
  context: Record<string, string>,
) {
  const code = error.code || "";
  const message = error.message || "";
  if (code === "40001") return staleJobPost();
  if (hasRefusedWords(error)) return refusedWordsFailure();
  if (code === "42501") {
    return apiFailure(
      "This account cannot publish or change job posts at the moment.",
      403,
      "posting_unavailable",
    );
  }
  if (code === "54000") {
    if (message.includes("24 hours")) {
      return apiFailure(
        "You can create up to 20 job posts a day. Please continue tomorrow.",
        429,
        "daily_limit",
      );
    }
    return message.includes("retain")
      ? apiFailure(
          "You have 250 job posts. Delete an old one first.",
          409,
          "post_limit",
        )
      : apiFailure(
          "You can have up to 50 published job posts. Close one first.",
          409,
          "published_limit",
        );
  }
  if (
    code === "23514" &&
    (message.startsWith("Published job posts require") ||
      message.includes("job_posts_published"))
  ) {
    return apiFailure(
      "Complete every required field before publishing.",
      400,
      "incomplete",
    );
  }
  if (code === "23514" && message.includes("cannot be deleted")) {
    return apiFailure(
      "Only drafts and closed job posts without applications can be deleted.",
      409,
      "not_possible",
    );
  }
  if (code === "23514" || code === "22023") {
    return apiFailure(
      "This is no longer possible. The job post has changed.",
      409,
      "not_possible",
    );
  }
  logJobPostError("job_post_change_failed", error, context);
  return apiFailure(
    "The job post could not be saved. Please try again.",
    500,
    "failed",
  );
}

export function staleJobPost() {
  return apiFailure(
    "This job post was changed somewhere else. Open it again and repeat the change.",
    409,
    "stale",
  );
}
