import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import { loadPublicJobPost } from "../../../../lib/jobPostsServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { removeFromList, saveToList } from "../../../../lib/savedListsServer";

type RouteContext = { params: Promise<{ id: string }> };

/** Saves an open job post for later. */
export async function PUT(request: Request, context: RouteContext) {
  return changeSavedJob(request, context, true);
}

export async function DELETE(request: Request, context: RouteContext) {
  return changeSavedJob(request, context, false);
}

async function changeSavedJob(
  request: Request,
  context: RouteContext,
  saved: boolean,
) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`saved-jobs:change:${user.id}`, 120, 600_000);
  if (limited) return limited;

  const jobPostId = (await context.params).id.trim().toLowerCase();
  if (!isCanonicalUuid(jobPostId)) return jobNotFound();
  if (saved) {
    const job = await loadPublicJobPost(jobPostId);
    if (!job.ok) {
      return job.status === 404
        ? jobNotFound()
        : apiFailure(job.error, job.status);
    }
  }
  const failure = saved
    ? await saveToList(service, "jobs", user.id, jobPostId)
    : await removeFromList(service, "jobs", user.id, jobPostId);
  return failure || privateNextResponse.json({ ok: true, saved });
}

function jobNotFound() {
  return apiFailure("This job post is no longer online.", 404, "job_not_found");
}
