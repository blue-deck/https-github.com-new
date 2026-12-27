import {
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { memberActionFailed } from "../../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

/** In how many conversations something new was written. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `messages:unread:${member.user.id}`,
    600,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const { data, error } = await member.service.rpc(
    "bluedeck_count_unread_conversations",
    { p_user_id: member.user.id },
  );
  if (error) return memberActionFailed("unread_not_counted", error);
  return privateNextResponse.json({ ok: true, count: Number(data) || 0 });
}
