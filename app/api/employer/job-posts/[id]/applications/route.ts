import type { NextRequest } from "next/server";
import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import { jobPostNotFound } from "../../../../../lib/employerJobsServer";
import type {
  EmployerJobApplication,
  JobApplicationStatus,
} from "../../../../../lib/jobApplications";
import {
  employerJobApplicationFromRow,
  jobApplicationSummaryFromRow,
  jobApplicationSummarySelect,
  loadApplicationTeamMembers,
  logJobApplicationError,
} from "../../../../../lib/jobApplicationsServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";

const pageSize = 50;
const statuses: readonly JobApplicationStatus[] = [
  "submitted",
  "reviewing",
  "shortlisted",
  "rejected",
  "hired",
];

type RouteContext = { params: Promise<{ id: string }> };

/** The applications for one of the employer's job posts, newest first. */
export async function GET(request: NextRequest, context: RouteContext) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`applications:read:${user.id}`, 300, 600_000);
  if (limited) return limited;

  const jobPostId = (await context.params).id.trim().toLowerCase();
  if (!isCanonicalUuid(jobPostId)) return jobPostNotFound();
  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const before = readCursor(searchParams.get("cursor"));
  if (
    before === undefined ||
    (status !== null && !statuses.includes(status as JobApplicationStatus))
  ) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }

  const [jobResult, pageResult] = await Promise.all([
    service
      .from("job_posts")
      .select(jobApplicationSummarySelect)
      .eq("id", jobPostId)
      .eq("created_by", user.id)
      .maybeSingle(),
    service.rpc("bluedeck_job_applications_page", {
      p_actor_user_id: user.id,
      p_job_post_id: jobPostId,
      p_before_submitted_at: before?.submittedAt ?? null,
      p_before_id: before?.id ?? null,
      p_limit: pageSize,
      p_status: status,
    }),
  ]);
  const failure = (error: unknown) => {
    logJobApplicationError("managed_applications_load_failed", error, {
      actorUserId: user.id,
      jobPostId,
    });
    return apiFailure(
      "Applications could not be loaded. Please try again.",
      500,
    );
  };
  if (jobResult.error) return failure(jobResult.error);
  if (!jobResult.data) return jobPostNotFound();
  if (pageResult.error?.code === "42501") {
    return apiFailure(
      "This account cannot manage applications at the moment.",
      403,
      "posting_unavailable",
    );
  }

  const job = jobApplicationSummaryFromRow(jobResult.data);
  const page = pageResult.data as {
    total: number;
    counts: Record<string, number>;
    rows: Array<{ id: string; submitted_at: string }>;
    has_more: boolean;
  } | null;
  if (!job || pageResult.error || !page) return failure(pageResult.error);

  const members = await loadApplicationTeamMembers(service, page.rows);
  if (!members.ok) return failure(members.error);
  const applications = page.rows.map((row) =>
    employerJobApplicationFromRow(row, members.members.get(row.id) || []),
  );
  if (applications.some((application) => !application)) {
    return failure(new Error("A stored application is not readable."));
  }

  const last = page.has_more ? page.rows.at(-1) : null;
  return privateNextResponse.json({
    ok: true,
    job,
    total: page.total,
    counts: page.counts,
    applications: applications as EmployerJobApplication[],
    nextCursor: last ? `${last.id}_${last.submitted_at}` : null,
  });
}

/** Where the next page starts: "<application id>_<exact moment>". */
function readCursor(value: string | null) {
  if (value === null) return null;
  const [id, submittedAt = "", ...rest] = value.split("_");
  return !rest.length &&
    isCanonicalUuid(id) &&
    submittedAt.length <= 40 &&
    !Number.isNaN(Date.parse(submittedAt))
    ? { id, submittedAt }
    : undefined;
}
