import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
  wrongField,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";
import { day } from "../../../../../lib/recordFields";
import {
  authenticateYachtMember,
  logYachtFailure,
  recordFailure,
} from "../../../../../lib/yachtAccessServer";
import { maximumHours } from "../../../../../lib/yachtCare";

type RouteContext = { params: Promise<{ id: string }> };

/** What the hour meters show now: { day, hours: { "<equipment>": 1240.5 } } */
export async function PUT(request: Request, context: RouteContext) {
  const member = await authenticateYachtMember(
    request,
    (await context.params).id,
  );
  if ("response" in member) return member.response;
  const { service, user, yacht } = member;

  const limited = memberRateLimit(`records:${user.id}`, 300, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 32 * 1024);
  if ("response" in body) return body.response;
  const shownOn = day.read(body.value.day);
  if (!shownOn) return wrongField("day");
  const hours = Object.entries(Object(body.value.hours));
  if (
    !hours.length ||
    hours.length > 300 ||
    !hours.every(
      ([id, shown]) =>
        isCanonicalUuid(id) &&
        typeof shown === "number" &&
        shown >= 0 &&
        shown <= maximumHours,
    )
  ) {
    return wrongField("hours");
  }

  const { data, error } = await service.rpc("bluedeck_set_running_hours", {
    p_user_id: user.id,
    p_yacht_id: yacht.id,
    p_hours: Object.fromEntries(hours),
    p_day: shownOn,
  });
  if (error) {
    logYachtFailure("hours_not_saved", error, yacht.id);
    return apiFailure("This could not be saved. Please try again.", 500);
  }
  if (data?.ok !== true) return recordFailure(data?.reason);
  return privateNextResponse.json({ ok: true });
}
