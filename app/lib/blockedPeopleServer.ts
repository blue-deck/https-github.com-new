import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { authenticateMember } from "./memberRequestServer";

type Asking = Awaited<ReturnType<typeof authenticateMember>> | null;

/**
 * Whom a member does not meet in the lists, because one of the two blocked the
 * other. Visitors, and members whose session has ended, meet everybody.
 */
async function peopleToHide(member: Asking) {
  if (!member || "response" in member) return null;
  const { data, error } = await member.service.rpc("bluedeck_people_to_hide", {
    p_user_id: member.user.id,
  });
  if (error) throw error;
  return data as { crew: string[]; employers: string[]; exceptJobs: string[] };
}

/** The people whose profiles are left out of Find Crew. */
export async function crewToHide(
  member: Asking,
): Promise<ReadonlySet<string> | undefined> {
  const people = await peopleToHide(member);
  return people?.crew.length ? new Set(people.crew) : undefined;
}

/** Whether a job post is left out of Find Jobs. */
export async function jobsToHide(member: Asking) {
  const people = await peopleToHide(member);
  if (!people?.employers.length) return undefined;
  const employers = new Set(people.employers);
  const except = new Set(people.exceptJobs);
  return (jobPostId: string, employer: string) =>
    employers.has(employer) && !except.has(jobPostId);
}

/** True when a block stands between a member and somebody else. */
export async function isOutOfReach(
  service: SupabaseClient,
  userId: string,
  otherUserId: string,
) {
  const { data, error } = await service.rpc("bluedeck_member_is_out_of_reach", {
    p_user_id: userId,
    p_other_user_id: otherUserId,
  });
  if (error) throw error;
  return data === true;
}
