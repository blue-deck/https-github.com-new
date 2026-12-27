import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { isCanonicalUuid } from "../../../../../../lib/activeBearerClaims";
import { deliverSoon } from "../../../../../../lib/deliveriesServer";
import {
  isEmployerJobApplicationStatus,
  type JobApplicationJobSummary,
} from "../../../../../../lib/jobApplications";
import {
  canManageJobApplications,
  employerJobApplicationFromRow,
  jobApplicationSummaryFromRow,
  jobApplicationSummarySelect,
  loadApplicationCandidateDetails,
  loadApplicationTeamMembers,
  logJobApplicationError,
  ownJobApplicationFromRow,
} from "../../../../../../lib/jobApplicationsServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../../lib/privateApiResponse";

type RouteContext = {
  params: Promise<{ id: string; applicationId: string }>;
};

/** One application with the profile the candidate sent along. */
export async function GET(request: NextRequest, context: RouteContext) {
  const opened = await openApplication(request, context, "read", 300);
  if ("response" in opened) return opened.response;
  const { service, userId, job, row } = opened;

  // A joint application has several people; without a choice the first counts.
  const memberId = request.nextUrl.searchParams.get("member") || "";
  if (memberId && !isCanonicalUuid(memberId)) return applicationNotFound();

  const [members, details] = await Promise.all([
    loadApplicationTeamMembers(service, [row]),
    loadApplicationCandidateDetails(service, row, memberId),
  ]);
  const application = employerJobApplicationFromRow(
    row,
    (members.ok && members.members.get(row.id)) || [],
  );
  if (!application || !details.ok) {
    logJobApplicationError("managed_application_load_failed", undefined, {
      actorUserId: userId,
      jobPostId: job.id,
      applicationId: row.id,
    });
    return apiFailure(
      "The application could not be loaded. Please try again.",
      500,
    );
  }
  return privateNextResponse.json({
    ok: true,
    job,
    application,
    memberId: details.details.memberId,
    candidate: details.details.candidate,
  });
}

/** The employer's decision. Every step can be taken back. */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const opened = await openApplication(request, context, "change", 200);
  if ("response" in opened) return opened.response;
  const { service, userId, job, row } = opened;

  const body = await readMemberJson(request, 4 * 1024);
  if ("response" in body) return body.response;
  const { status, version } = body.value;
  if (
    !isEmployerJobApplicationStatus(status) ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 1
  ) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }

  const { data, error } = await service.rpc(
    "bluedeck_update_job_application_status",
    {
      p_application_id: row.id,
      p_publisher_user_id: userId,
      p_status: status,
      p_expected_version: version,
    },
  );
  if (error) {
    if (error.code === "40001") {
      return apiFailure(
        "This application was changed somewhere else. Please look at it again.",
        409,
        "stale",
      );
    }
    if (error.code === "23514") {
      return apiFailure(
        "This application can no longer be reopened. Its details were deleted 30 days after the rejection.",
        409,
        "details_deleted",
      );
    }
    if (error.code === "42501") return postingUnavailable();
    logJobApplicationError("managed_application_update_failed", error, {
      actorUserId: userId,
      jobPostId: job.id,
      applicationId: row.id,
    });
    return apiFailure(
      "The decision could not be saved. Please try again.",
      500,
    );
  }

  deliverSoon(service);
  const application = ownJobApplicationFromRow(
    Array.isArray(data) ? data[0] : data,
  );
  return privateNextResponse.json({
    ok: true,
    status: application?.status ?? status,
    version: application?.version ?? version + 1,
  });
}

type ApplicationRow = { id: string } & Record<string, unknown>;

async function openApplication(
  request: NextRequest,
  context: RouteContext,
  purpose: string,
  limit: number,
): Promise<
  | {
      service: SupabaseClient;
      userId: string;
      job: JobApplicationJobSummary;
      row: ApplicationRow;
    }
  | { response: Response }
> {
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  const { service, user } = member;
  const limited = memberRateLimit(
    `application:${purpose}:${user.id}`,
    limit,
    600_000,
  );
  if (limited) return { response: limited };

  const params = await context.params;
  const jobPostId = params.id.trim().toLowerCase();
  const applicationId = params.applicationId.trim().toLowerCase();
  if (!isCanonicalUuid(jobPostId) || !isCanonicalUuid(applicationId)) {
    return { response: applicationNotFound() };
  }

  const [authority, post, stored] = await Promise.all([
    canManageJobApplications(service, user.id, jobPostId),
    service
      .from("job_posts")
      .select(jobApplicationSummarySelect)
      .eq("id", jobPostId)
      .eq("created_by", user.id)
      .maybeSingle(),
    service
      .from("job_applications")
      .select("*")
      .eq("id", applicationId)
      .eq("job_post_id", jobPostId)
      .neq("status", "withdrawn")
      .maybeSingle(),
  ]);
  const job = jobApplicationSummaryFromRow(post.data);
  if (!authority.ok || post.error || stored.error || (post.data && !job)) {
    const error = post.error || stored.error;
    logJobApplicationError("managed_application_lookup_failed", error, {
      actorUserId: user.id,
      jobPostId,
      applicationId,
    });
    return {
      response: apiFailure(
        "The application could not be loaded. Please try again.",
        500,
      ),
    };
  }
  // Strangers cannot tell a hidden application from one that does not exist.
  if (!job || !stored.data) return { response: applicationNotFound() };
  if (!authority.allowed) return { response: postingUnavailable() };
  return { service, userId: user.id, job, row: stored.data as ApplicationRow };
}

function applicationNotFound() {
  return apiFailure(
    "This application no longer exists. The candidate may have withdrawn it.",
    404,
    "application_not_found",
  );
}

function postingUnavailable() {
  return apiFailure(
    "This account cannot manage applications at the moment.",
    403,
    "posting_unavailable",
  );
}
