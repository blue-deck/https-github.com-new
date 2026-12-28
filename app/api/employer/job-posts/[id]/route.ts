import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import {
  addJobPost,
  jobPostChangeFailure,
  jobPostNotFound,
  loadOwnJobPost,
  newJobPostId,
  staleJobPost,
} from "../../../../lib/employerJobsServer";
import type { EmployerJobPost } from "../../../../lib/jobPosts";
import {
  employerJobPostFromRow,
  employerJobPostSelect,
  jobPostMutationColumns,
  logJobPostError,
  maximumJobPostRequestBytes,
  parseJobPostMutation,
  verifyJobPostingAuthority,
} from "../../../../lib/jobPostsServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { renewHomePage } from "../../../../lib/pageRenewal";
import { privateNextResponse } from "../../../../lib/privateApiResponse";

type RouteContext = { params: Promise<{ id: string }> };

/** One job post of the signed-in employer. */
export async function GET(request: NextRequest, context: RouteContext) {
  const opened = await openJobPost(request, context, "read", 240);
  if ("response" in opened) return opened.response;
  const { service, job } = opened;
  return privateNextResponse.json({
    ok: true,
    job,
    deletable: await isDeletable(service, job),
  });
}

/**
 * Whoever applied keeps the job post in their own list, even after a
 * withdrawal. The database checks this again when it deletes.
 */
async function isDeletable(service: SupabaseClient, job: EmployerJobPost) {
  if (job.status === "published") return false;
  const { data, error } = await service
    .from("job_applications")
    .select("id")
    .eq("job_post_id", job.id)
    .limit(1);
  return !error && data.length === 0;
}

/** Saves the whole form: a draft, a draft that goes online, or an edit. */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const opened = await openJobPost(request, context, "change", 120);
  if ("response" in opened) return opened.response;
  const { service, userId, job } = opened;

  const body = await readMemberJson(request, maximumJobPostRequestBytes);
  if ("response" in body) return body.response;
  const parsed = parseJobPostMutation(body.value, "update");
  if (!parsed.ok) return apiFailure(parsed.error, 400, "invalid_job_post");
  if (parsed.data.version === null) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }

  const { data, error } = await service
    .from("job_posts")
    .update({ ...jobPostMutationColumns(parsed.data), updated_by: userId })
    .eq("id", job.id)
    .eq("created_by", userId)
    .eq("version", parsed.data.version)
    .select(employerJobPostSelect)
    .maybeSingle();
  if (error) {
    return jobPostChangeFailure(error, {
      actorUserId: userId,
      jobPostId: job.id,
    });
  }
  if (!data) return staleJobPost();
  renewHomePage();
  return savedJobPost(data);
}

/** Another month online, the end of a post, or a new draft made from it. */
export async function POST(request: NextRequest, context: RouteContext) {
  const opened = await openJobPost(request, context, "change", 120);
  if ("response" in opened) return opened.response;
  const { service, userId, job } = opened;

  const body = await readMemberJson(request, 4 * 1024);
  if ("response" in body) return body.response;
  const { action, version, reason, copyId } = body.value;

  if (action === "copy") {
    const id = newJobPostId(copyId);
    if (id && id !== job.id) return copyJobPost(service, userId, job, id);
  }
  if (!isVersion(version)) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  if (action === "extend") {
    return changeJobPost(service, "bluedeck_extend_job_post", {
      p_actor_user_id: userId,
      p_job_post_id: job.id,
      p_expected_version: version,
    });
  }
  if (action === "close" && (reason === "filled" || reason === "cancelled")) {
    return changeJobPost(service, "bluedeck_close_job_post", {
      p_actor_user_id: userId,
      p_job_post_id: job.id,
      p_expected_version: version,
      p_reason: reason,
    });
  }
  return apiFailure("The request is not valid.", 400, "invalid_request");
}

/** Deletes a draft, or a closed post nobody applied to. */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const opened = await openJobPost(request, context, "change", 120);
  if ("response" in opened) return opened.response;
  const { service, userId, job } = opened;

  const version = Number(request.nextUrl.searchParams.get("version"));
  if (!isVersion(version)) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  const { error } = await service.rpc("bluedeck_delete_job_post", {
    p_actor_user_id: userId,
    p_job_post_id: job.id,
    p_expected_version: version,
  });
  if (error) {
    return jobPostChangeFailure(error, {
      actorUserId: userId,
      jobPostId: job.id,
    });
  }
  return privateNextResponse.json({ ok: true });
}

async function openJobPost(
  request: NextRequest,
  context: RouteContext,
  purpose: string,
  limit: number,
): Promise<
  | { service: SupabaseClient; userId: string; job: EmployerJobPost }
  | { response: Response }
> {
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  const { service, user } = member;
  const limited = memberRateLimit(
    `job-post:${purpose}:${user.id}`,
    limit,
    600_000,
  );
  if (limited) return { response: limited };

  const jobPostId = (await context.params).id.trim().toLowerCase();
  if (!isCanonicalUuid(jobPostId)) return { response: jobPostNotFound() };
  try {
    const job = await loadOwnJobPost(service, user.id, jobPostId);
    return job
      ? { service, userId: user.id, job }
      : { response: jobPostNotFound() };
  } catch (error) {
    logJobPostError("own_job_post_load_failed", error, {
      actorUserId: user.id,
      jobPostId,
    });
    return {
      response: apiFailure(
        "The job post could not be loaded. Please try again.",
        500,
      ),
    };
  }
}

async function changeJobPost(
  service: SupabaseClient,
  change: "bluedeck_extend_job_post" | "bluedeck_close_job_post",
  values: Record<string, unknown>,
) {
  const { data, error } = await service.rpc(change, values);
  if (error) {
    return jobPostChangeFailure(error, {
      actorUserId: String(values.p_actor_user_id),
      jobPostId: String(values.p_job_post_id),
    });
  }
  renewHomePage();
  return savedJobPost(Array.isArray(data) ? data[0] : data);
}

async function copyJobPost(
  service: SupabaseClient,
  userId: string,
  job: EmployerJobPost,
  copyId: string,
) {
  const authority = await verifyJobPostingAuthority(service, userId);
  if (!authority.ok) {
    return apiFailure(authority.error, authority.status, "posting_unavailable");
  }

  const today = new Date().toISOString().slice(0, 10);
  const context = { actorUserId: userId, jobPostId: job.id };
  try {
    const added = await addJobPost(
      service,
      userId,
      copyId,
      jobPostMutationColumns({
        ...job,
        // A date that has passed would only be overlooked.
        startDate:
          job.startDate && job.startDate >= today ? job.startDate : null,
        salaryMin: job.salary?.min ?? null,
        salaryMax: job.salary?.max ?? null,
        salaryCurrency: job.salary?.currency ?? "EUR",
        salaryPeriod: job.salary?.period ?? "month",
        status: "draft",
        version: null,
      }),
    );
    if (added.earlier) {
      return privateNextResponse.json({ ok: true, job: added.earlier });
    }
    if (added.error) return jobPostChangeFailure(added.error, context);
    return savedJobPost(added.data, 201);
  } catch (error) {
    return jobPostChangeFailure(error as Error, context);
  }
}

function savedJobPost(row: unknown, status = 200) {
  const job = employerJobPostFromRow(row);
  if (job) return privateNextResponse.json({ ok: true, job }, { status });
  logJobPostError("invalid_saved_job_record");
  return apiFailure(
    "The job post was saved, but it could not be shown. Please reload the page.",
    500,
  );
}

function isVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
