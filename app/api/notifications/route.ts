import type { NextRequest } from "next/server";
import {
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../lib/memberRequestServer";
import {
  invalidRequest,
  memberActionFailed,
} from "../../lib/memberSubjectsServer";
import {
  notificationPageSize,
  type NotificationList,
} from "../../lib/notifications";
import { privateNextResponse } from "../../lib/privateApiResponse";

export const runtime = "nodejs";

/** The newest entries, or with `before` the ones before that entry. */
export async function GET(request: NextRequest) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `notifications:list:${member.user.id}`,
    600,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const before = request.nextUrl.searchParams.get("before");
  if (before !== null && !isEntryId(Number(before))) return invalidRequest();
  const { data, error } = await member.service.rpc(
    "bluedeck_list_notifications",
    {
      p_user_id: member.user.id,
      p_before_id: before === null ? null : Number(before),
      p_limit: notificationPageSize,
    },
  );
  if (error) return memberActionFailed("notifications_not_loaded", error);
  return privateNextResponse.json({ ok: true, ...(data as NotificationList) });
}

/** Marks as read what leads to one page, or everything up to an entry. */
export async function PATCH(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `notifications:read:${member.user.id}`,
    1_200,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const body = await readMemberJson(request, 1_024);
  if ("response" in body) return body.response;
  const { link, upTo } = body.value;
  const page =
    typeof link === "string" && link.startsWith("/") && link.length <= 200
      ? link
      : null;
  const entry = isEntryId(upTo) ? upTo : null;
  if (!page === !entry) return invalidRequest();
  const { error } = await member.service.rpc(
    "bluedeck_mark_notifications_read",
    { p_user_id: member.user.id, p_link: page, p_until_id: entry },
  );
  return error
    ? memberActionFailed("notifications_not_marked", error)
    : privateNextResponse.json({ ok: true });
}

function isEntryId(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}
