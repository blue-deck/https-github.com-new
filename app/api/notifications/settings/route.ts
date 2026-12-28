import { isLanguage } from "../../../lib/languages";
import {
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../lib/memberRequestServer";
import {
  invalidRequest,
  memberActionFailed,
} from "../../../lib/memberSubjectsServer";
import {
  notificationTopics,
  type NotificationSettings,
} from "../../../lib/notifications";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `notifications:settings:${member.user.id}`,
    300,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const { data, error } = await member.service.rpc(
    "bluedeck_read_notification_settings",
    { p_user_id: member.user.id, p_session_id: member.sessionId },
  );
  if (error) return memberActionFailed("notification_settings_not_read", error);
  return privateNextResponse.json({
    ok: true,
    ...(data as NotificationSettings),
  });
}

/** Saves what is named; everything else stays as it is. */
export async function PATCH(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `notifications:save:${member.user.id}`,
    120,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const body = await readMemberJson(request, 1_024);
  if ("response" in body) return body.response;
  const { language, topicsOff, byEmail } = body.value;
  if (
    (language !== undefined && !isLanguage(language)) ||
    (byEmail !== undefined && typeof byEmail !== "boolean") ||
    (topicsOff !== undefined && !Array.isArray(topicsOff))
  ) {
    return invalidRequest();
  }
  const { error } = await member.service.rpc(
    "bluedeck_save_notification_settings",
    {
      p_user_id: member.user.id,
      p_language: language ?? null,
      p_topics_off: topicsOff
        ? notificationTopics.filter((topic) => topicsOff.includes(topic))
        : null,
      p_by_email: byEmail ?? null,
    },
  );
  return error
    ? memberActionFailed("notification_settings_not_saved", error)
    : privateNextResponse.json({ ok: true });
}
