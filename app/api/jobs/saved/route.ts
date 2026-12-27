import {
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { loadSavedJobs, savedListFailure } from "../../../lib/savedListsServer";

/** The job posts the member saved for later. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`saved-jobs:read:${user.id}`, 240, 600_000);
  if (limited) return limited;

  try {
    const jobs = await loadSavedJobs(service, user.id);
    return privateNextResponse.json({ ok: true, jobs });
  } catch (error) {
    return savedListFailure("load_failed", error);
  }
}
