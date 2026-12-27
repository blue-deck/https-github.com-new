import {
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { memberActionFailed } from "../../../lib/memberSubjectsServer";
import type { UnreadOverview } from "../../../lib/notifications";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

/** What waits for a member: every open page asks for this once a minute. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `notifications:unread:${member.user.id}`,
    600,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const { data, error } = await member.service.rpc("bluedeck_unread_overview", {
    p_user_id: member.user.id,
  });
  if (error) return memberActionFailed("unread_not_counted", error);
  return privateNextResponse.json({ ok: true, ...(data as UnreadOverview) });
}
