import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import { deliverSoon } from "../../../../lib/deliveriesServer";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
  refusedWordsFailure,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { hasRefusedWords } from "../../../../lib/refusedWords";
import {
  authenticateYachtMember,
  logYachtFailure,
} from "../../../../lib/yachtAccessServer";
import type { YachtWorkList } from "../../../../lib/yachtWork";
import {
  countFinishedWork,
  loadFinishedWork,
  loadOpenWork,
  loadYachtPeople,
  loadYachtPlaces,
  readNewWork,
  workFailure,
} from "../../../../lib/yachtWorkServer";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Open defects and work of the yacht. With ?finished=1 the finished ones; with
 * `before` those that were finished before this moment.
 */
export async function GET(request: Request, context: RouteContext) {
  const member = await authenticateYachtMember(
    request,
    (await context.params).id,
  );
  if ("response" in member) return member.response;
  const { service, yacht } = member;

  const search = new URL(request.url).searchParams;
  const before = search.get("before");
  if (before && !Number.isFinite(Date.parse(before))) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  try {
    if (search.get("finished") === "1") {
      return privateNextResponse.json({
        ok: true,
        work: await loadFinishedWork(service, yacht.id, before),
      });
    }
    const [people, places, open, finished] = await Promise.all([
      loadYachtPeople(service, yacht),
      loadYachtPlaces(service, yacht.id),
      loadOpenWork(service, yacht.id),
      countFinishedWork(service, yacht.id),
    ]);
    const list: YachtWorkList = {
      yacht: { id: yacht.id, name: yacht.name || "" },
      me: {
        profileId: member.profileId,
        department: member.membership?.department || "",
      },
      isCaptain: member.place === "captain",
      people,
      places,
      open,
      finished,
    };
    return privateNextResponse.json({ ok: true, ...list });
  } catch (error) {
    logYachtFailure("work_load_failed", error, yacht.id);
    return apiFailure("The work could not be loaded. Please try again.", 500);
  }
}

/**
 * Writes down a defect or work. The page makes its id: sent once more after a
 * lost answer it stays one entry.
 */
export async function POST(request: Request, context: RouteContext) {
  const member = await authenticateYachtMember(
    request,
    (await context.params).id,
  );
  if ("response" in member) return member.response;
  const { service, user, yacht } = member;

  const limited = memberRateLimit(`work:${user.id}`, 200, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 32 * 1024);
  if ("response" in body) return body.response;
  const { id } = body.value;
  const work = readNewWork(body.value);
  if ("problem" in work) return apiFailure(work.problem, 400, work.code);
  if (typeof id !== "string" || !isCanonicalUuid(id)) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }

  const { data, error } = await service.rpc("bluedeck_add_work_order", {
    p_user_id: user.id,
    p_yacht_id: yacht.id,
    p_id: id,
    p_work: work,
  });
  if (error) {
    if (hasRefusedWords(error)) return refusedWordsFailure();
    logYachtFailure("work_add_failed", error, yacht.id);
    return apiFailure("This could not be saved. Please try again.", 500);
  }
  if (data?.ok !== true) return workFailure(data?.reason);
  deliverSoon(service);
  return privateNextResponse.json(
    { ok: true, id, number: data.number },
    { status: 201 },
  );
}
