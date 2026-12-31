import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
  refusedWordsFailure,
  wrongField,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { day, needed, readRecord, words } from "../../../../lib/recordFields";
import { hasRefusedWords } from "../../../../lib/refusedWords";
import type { YachtRest } from "../../../../lib/restHours";
import { loadRestMonth } from "../../../../lib/restHoursServer";
import {
  authenticateYachtMember,
  logYachtFailure,
  readYacht,
  recordFailure,
} from "../../../../lib/yachtAccessServer";
import { askedMonth } from "../../../../lib/yachtLogServer";
import { placeOfMember } from "../../../../lib/yachtPeopleServer";

type RouteContext = { params: Promise<{ id: string }> };

/** Hours of work and rest of one month: ?month=2027-01. */
export async function GET(request: Request, context: RouteContext) {
  return readYacht(request, (await context.params).id, async (member) => {
    const month = askedMonth(request);
    return {
      ...placeOfMember(member),
      month,
      people: await loadRestMonth(member, month),
    } satisfies YachtRest;
  });
}

const dayFields = {
  day: needed(day),
  work: {
    needed: true,
    read: (value: unknown) =>
      typeof value === "string" && /^[01]{48}$/.test(value) ? value : undefined,
  },
  note: words(500),
};

/** Writes the hours of one person down: { profileId, days: [{ day, work }] } */
export async function PUT(request: Request, context: RouteContext) {
  const asked = await askAbout(request, context);
  if ("response" in asked) return asked.response;
  const { member, value, profileId } = asked;
  const { service, user, yacht } = member;

  const sent = Array.isArray(value.days) ? value.days : [];
  const days = sent.map((entry) => readRecord(dayFields, Object(entry), true));
  if (!days.length || days.length > 31 || days.some((one) => "wrong" in one)) {
    return wrongField("days");
  }
  const { data, error } = await service.rpc("bluedeck_save_rest_days", {
    p_user_id: user.id,
    p_yacht_id: yacht.id,
    p_crew_profile_id: profileId,
    p_days: days.map((one) => ("record" in one ? one.record : null)),
  });
  if (error) {
    if (hasRefusedWords(error)) return refusedWordsFailure();
    logYachtFailure("rest_not_saved", error, yacht.id);
    return apiFailure("This could not be saved. Please try again.", 500);
  }
  if (data?.ok !== true) return recordFailure(data?.reason);
  return privateNextResponse.json({ ok: true });
}

/** Agrees to a month: { profileId, month: "2027-01" } */
export async function POST(request: Request, context: RouteContext) {
  const asked = await askAbout(request, context);
  if ("response" in asked) return asked.response;
  const { member, value, profileId } = asked;
  const { service, user, yacht } = member;

  const first = day.read(`${value.month}-01`);
  if (!first) return wrongField("month");
  const { data, error } = await service.rpc("bluedeck_agree_to_rest_month", {
    p_user_id: user.id,
    p_yacht_id: yacht.id,
    p_crew_profile_id: profileId,
    p_month: first,
  });
  if (error) {
    logYachtFailure("rest_not_agreed", error, yacht.id);
    return apiFailure("This could not be saved. Please try again.", 500);
  }
  if (data?.ok !== true) return recordFailure(data?.reason);
  return privateNextResponse.json({ ok: true });
}

async function askAbout(request: Request, context: RouteContext) {
  const member = await authenticateYachtMember(
    request,
    (await context.params).id,
  );
  if ("response" in member) return member;
  const limited = memberRateLimit(`records:${member.user.id}`, 300, 600_000);
  if (limited) return { response: limited };
  const body = await readMemberJson(request, 32 * 1024);
  if ("response" in body) return body;
  const { profileId } = body.value;
  return typeof profileId === "string" && isCanonicalUuid(profileId)
    ? { member, value: body.value, profileId }
    : { response: wrongField("profileId") };
}
