import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { authenticateMember } from "./memberRequestServer";

const nobody: ReadonlySet<string> = new Set();

/**
 * Whom a member does not meet in a list, because one of the two blocked the
 * other. Visitors, and members whose session has ended, meet everybody.
 */
export async function peopleToHide(
  member: Awaited<ReturnType<typeof authenticateMember>> | null,
  list: "crew" | "jobs",
): Promise<ReadonlySet<string>> {
  if (!member || "response" in member) return nobody;
  const { data, error } = await member.service.rpc("bluedeck_people_to_hide", {
    p_user_id: member.user.id,
  });
  if (error) throw error;
  return new Set<string>(data[list]);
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
