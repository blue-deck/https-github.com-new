import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import { deliverSoon } from "../../../../../lib/deliveriesServer";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
  refusedWordsFailure,
  wrongField,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";
import { hasRefusedWords } from "../../../../../lib/refusedWords";
import {
  authenticateYachtMember,
  logYachtFailure,
  readYacht,
  recordFailure,
} from "../../../../../lib/yachtAccessServer";
import {
  loadYachtPeople,
  placeOfMember,
} from "../../../../../lib/yachtPeopleServer";
import { loadYachtPlaces } from "../../../../../lib/yachtPlacesServer";
import { emptyStorageSoon } from "../../../../../lib/yachtRecordsServer";
import type { WorkOrderPage } from "../../../../../lib/yachtWork";
import {
  loadWorkOrder,
  readWorkChange,
} from "../../../../../lib/yachtWorkServer";

type RouteContext = { params: Promise<{ id: string; workId: string }> };

/** One defect or work with its photos and everything written about it. */
export async function GET(request: Request, context: RouteContext) {
  const { id, workId } = await context.params;
  return readYacht(request, id, async (member) => {
    if (!isCanonicalUuid(workId)) return null;
    const { service, yacht } = member;
    const [work, people, places] = await Promise.all([
      loadWorkOrder(member, workId),
      loadYachtPeople(service, yacht),
      loadYachtPlaces(service, yacht.id),
    ]);
    if (!work) return null;
    return {
      ...placeOfMember(member),
      people,
      places,
      work,
    } satisfies WorkOrderPage;
  });
}

/** Changes what was sent, and nothing else. */
export async function PATCH(request: Request, context: RouteContext) {
  const place = await findPlace(request, context);
  if ("response" in place) return place.response;
  const { member, workId } = place;
  const { service, user, yacht } = member;

  const limited = memberRateLimit(`work:${user.id}`, 200, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 32 * 1024);
  if ("response" in body) return body.response;
  const change = readWorkChange(body.value);
  if ("wrong" in change) return wrongField(change.wrong);

  const { data, error } = await service.rpc("bluedeck_change_work_order", {
    p_user_id: user.id,
    p_id: workId,
    p_change: change.record,
  });
  if (error) {
    if (hasRefusedWords(error)) return refusedWordsFailure();
    logYachtFailure("work_change_failed", error, yacht.id);
    return apiFailure("This could not be saved. Please try again.", 500);
  }
  if (data?.ok !== true) return recordFailure(data?.reason);
  deliverSoon(service);
  return privateNextResponse.json({ ok: true });
}

/** Deletes an entry with its notes and photos. */
export async function DELETE(request: Request, context: RouteContext) {
  const place = await findPlace(request, context);
  if ("response" in place) return place.response;
  const { member, workId } = place;
  const { service, user, yacht } = member;

  const limited = memberRateLimit(`work:${user.id}`, 200, 600_000);
  if (limited) return limited;
  const { data, error } = await service.rpc("bluedeck_delete_work_order", {
    p_user_id: user.id,
    p_id: workId,
  });
  if (error) {
    logYachtFailure("work_delete_failed", error, yacht.id);
    return apiFailure("This could not be deleted. Please try again.", 500);
  }
  if (data?.ok !== true) return recordFailure(data?.reason);
  emptyStorageSoon(member);
  return privateNextResponse.json({ ok: true });
}

async function findPlace(request: Request, context: RouteContext) {
  const { id, workId } = await context.params;
  const member = await authenticateYachtMember(request, id);
  if ("response" in member) return member;
  const wanted = workId.trim().toLowerCase();
  return isCanonicalUuid(wanted)
    ? { member, workId: wanted }
    : { response: recordFailure("not_found") };
}
