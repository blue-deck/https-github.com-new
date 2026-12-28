import type { NextRequest } from "next/server";
import {
  addJobPost,
  jobPostChangeFailure,
  newJobPostId,
  staleJobPost,
} from "../../../lib/employerJobsServer";
import type { EmployerJobPost } from "../../../lib/jobPosts";
import {
  employerJobPostFromRow,
  employerJobPostSelect,
  jobPostMutationColumns,
  loadJobPostingWorkspaceAuthority,
  logJobPostError,
  maximumJobPostRequestBytes,
  parseJobPostMutation,
  verifyJobPostingAuthority,
} from "../../../lib/jobPostsServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../lib/memberRequestServer";
import { renewHomePage } from "../../../lib/pageRenewal";
import { privateNextResponse } from "../../../lib/privateApiResponse";

const maximumJobPostsPerAccount = 250;

/** The employer's job posts with the number of applications for each. */
export async function GET(request: NextRequest) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`job-posts:read:${user.id}`, 240, 600_000);
  if (limited) return limited;

  const authority = await loadJobPostingWorkspaceAuthority(service, user.id);
  if (!authority.ok) return apiFailure(authority.error, authority.status);

  const [posts, counts] = await Promise.all([
    service
      .from("job_posts")
      .select(employerJobPostSelect)
      .eq("created_by", user.id)
      .order("updated_at", { ascending: false })
      .limit(maximumJobPostsPerAccount),
    service.rpc("bluedeck_job_application_counts", {
      p_actor_user_id: user.id,
    }),
  ]);
  const jobs = (posts.data || []).map(employerJobPostFromRow);
  if (posts.error || jobs.some((job) => !job)) {
    logJobPostError("employer_job_listing_load_failed", posts.error, {
      actorUserId: user.id,
    });
    return apiFailure(
      "Your job posts could not be loaded. Please try again.",
      500,
    );
  }
  if (counts.error) {
    // The list itself is still useful without the numbers.
    logJobPostError(
      "employer_job_application_counts_load_failed",
      counts.error,
      {
        actorUserId: user.id,
      },
    );
  }

  return privateNextResponse.json({
    ok: true,
    capabilities: authority.capabilities,
    jobs: jobs as EmployerJobPost[],
    applications: counts.error ? null : applicationCounts(counts.data),
  });
}

/**
 * Creates a job post: as a draft, or online at once. The browser chooses the
 * id, so that a repeated request changes the same post.
 */
export async function POST(request: NextRequest) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`job-posts:create:${user.id}`, 40, 3_600_000);
  if (limited) return limited;

  const body = await readMemberJson(request, maximumJobPostRequestBytes);
  if ("response" in body) return body.response;
  const { id: chosenId, ...values } = body.value;
  const id = newJobPostId(chosenId);
  if (!id) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  const parsed = parseJobPostMutation(values, "create");
  if (!parsed.ok) return apiFailure(parsed.error, 400, "invalid_job_post");

  const authority = await verifyJobPostingAuthority(service, user.id);
  if (!authority.ok) {
    return apiFailure(authority.error, authority.status, "posting_unavailable");
  }

  const columns = jobPostMutationColumns(parsed.data);
  let saved: {
    data?: unknown;
    error?: { code?: string; message?: string } | null;
  };
  try {
    const added = await addJobPost(service, user.id, id, columns);
    if (added.earlier && added.earlier.version !== 1) return staleJobPost();
    saved = added.earlier
      ? await service
          .from("job_posts")
          .update({ ...columns, updated_by: user.id })
          .eq("id", id)
          .eq("created_by", user.id)
          .eq("version", 1)
          .select(employerJobPostSelect)
          .maybeSingle()
      : added;
  } catch (error) {
    return jobPostChangeFailure(error as Error, { actorUserId: user.id });
  }
  if (saved.error) {
    return jobPostChangeFailure(saved.error, { actorUserId: user.id });
  }
  if (!saved.data) return staleJobPost();

  renewHomePage();
  const job = employerJobPostFromRow(saved.data);
  if (job) return privateNextResponse.json({ ok: true, job }, { status: 201 });
  logJobPostError("invalid_created_job_record", undefined, {
    actorUserId: user.id,
  });
  return apiFailure(
    "The job post was saved, but it could not be shown. Please reload the page.",
    500,
  );
}

/** For each job post: how many applications there are and how many are new. */
function applicationCounts(rows: unknown) {
  const counts: Record<string, { total: number; fresh: number }> = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    counts[String(row.job_post_id)] = {
      total: Number(row.application_count) || 0,
      fresh: Number(row.new_application_count) || 0,
    };
  }
  return counts;
}
