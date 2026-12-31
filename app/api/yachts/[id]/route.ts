import { after } from "next/server";
import { isCalendarDay } from "../../../lib/checklists";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { drainStorageDeletions } from "../../../lib/storageDeletionServer";
import {
  authenticateYachtMember,
  authenticateYachtOwner,
  logYachtFailure,
  yachtNotFound,
} from "../../../lib/yachtAccessServer";
import { loadYachtOverview } from "../../../lib/yachtOverviewServer";
import { changeYacht } from "../../../lib/yachtWorkspaceServer";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** One yacht and what waits there for whoever asks. */
export async function GET(request: Request, context: RouteContext) {
  const member = await authenticateYachtMember(
    request,
    (await context.params).id,
  );
  if ("response" in member) return member.response;

  const requestedDay = new URL(request.url).searchParams.get("today");
  const today = isCalendarDay(requestedDay)
    ? requestedDay
    : new Date().toISOString().slice(0, 10);
  try {
    return privateNextResponse.json({
      ok: true,
      ...(await loadYachtOverview(member, today)),
    });
  } catch (error) {
    logYachtFailure("yacht_overview_failed", error, member.yacht.id);
    return apiFailure("This yacht could not be loaded. Please try again.", 500);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  return changeYacht(request, (await context.params).id);
}

/** Deletes a yacht with its checklists, documents and files. */
export async function DELETE(request: Request, context: RouteContext) {
  const owner = await authenticateYachtOwner(
    request,
    (await context.params).id,
  );
  if ("response" in owner) return owner.response;
  const { service, user, yacht } = owner;

  const limited = memberRateLimit(`yacht:delete:${user.id}`, 10, 10 * 60_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 2_048);
  if ("response" in body) return body.response;

  const { data, error } = await service.rpc("bluedeck_delete_yacht", {
    p_actor_user_id: user.id,
    p_yacht_id: yacht.id,
    p_confirmation:
      typeof body.value.confirmation === "string"
        ? body.value.confirmation
        : "",
  });
  if (error) {
    logYachtFailure("yacht_delete_failed", error, yacht.id);
    return apiFailure("The yacht could not be deleted. Please try again.", 500);
  }
  if (data?.ok !== true) {
    if (data?.reason === "name_mismatch") {
      return apiFailure("The yacht name does not match.", 400, "name_mismatch");
    }
    return data?.reason === "paused"
      ? apiFailure(
          "BlueDeck has paused your invitations, so a yacht cannot be deleted right now. Please contact BlueDeck.",
          409,
          "yacht_paused",
        )
      : yachtNotFound();
  }

  // The records are gone. Their files follow right after the answer; the
  // nightly job removes whatever could not be removed now.
  after(async () => {
    try {
      await drainStorageDeletions(service, Date.now() + 20_000);
    } catch (drainError) {
      logYachtFailure("yacht_files_pending", drainError, yacht.id);
    }
  });
  return privateNextResponse.json({ ok: true });
}
