import { after } from "next/server";
import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import { deliverSoon } from "../../../../../lib/deliveriesServer";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
  refusedWordsFailure,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";
import { hasRefusedWords } from "../../../../../lib/refusedWords";
import { drainStorageDeletions } from "../../../../../lib/storageDeletionServer";
import {
  authenticateYachtMember,
  logYachtFailure,
} from "../../../../../lib/yachtAccessServer";
import type { WorkOrderPage } from "../../../../../lib/yachtWork";
import {
  loadWorkOrder,
  loadYachtPeople,
  loadYachtPlaces,
  readWorkChange,
  workFailure,
} from "../../../../../lib/yachtWorkServer";

type RouteContext = { params: Promise<{ id: string; workId: string }> };

/** One defect or work with its photos and everything written about it. */
export async function GET(request: Request, context: RouteContext) {
  const place = await findPlace(request, context);
  if ("response" in place) return place.response;
  const { member, workId } = place;
  const { service, yacht } = member;

  try {
    const [work, people, places] = await Promise.all([
      loadWorkOrder(member, workId),
      loadYachtPeople(service, yacht),
      loadYachtPlaces(service, yacht.id),
    ]);
    if (!work) return workFailure("not_found");
    const page: WorkOrderPage = {
      yacht: { id: yacht.id, name: yacht.name || "" },
      me: { profileId: member.profileId },
      isCaptain: member.place === "captain",
      people,
      places,
      work,
    };
    return privateNextResponse.json({ ok: true, ...page });
  } catch (error) {
    logYachtFailure("work_load_failed", error, yacht.id);
    return apiFailure("The work could not be loaded. Please try again.", 500);
  }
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
  if ("problem" in change) return apiFailure(change.problem, 400, change.code);

  const { data, error } = await service.rpc("bluedeck_change_work_order", {
    p_user_id: user.id,
    p_id: workId,
    p_change: change,
  });
  if (error) {
    if (hasRefusedWords(error)) return refusedWordsFailure();
    logYachtFailure("work_change_failed", error, yacht.id);
    return apiFailure("This could not be saved. Please try again.", 500);
  }
  if (data?.ok !== true) return workFailure(data?.reason);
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
  if (data?.ok !== true) return workFailure(data?.reason);
  after(async () => {
    try {
      await drainStorageDeletions(service, Date.now() + 15_000);
    } catch (drainError) {
      logYachtFailure("work_photos_pending", drainError, yacht.id);
    }
  });
  return privateNextResponse.json({ ok: true });
}

async function findPlace(request: Request, context: RouteContext) {
  const { id, workId } = await context.params;
  const member = await authenticateYachtMember(request, id);
  if ("response" in member) return member;
  const wanted = workId.trim().toLowerCase();
  return isCanonicalUuid(wanted)
    ? { member, workId: wanted }
    : { response: workFailure("not_found") };
}
