import { after } from "next/server";
import { isCalendarDay } from "../../../lib/checklists";
import { expiryState, worstExpiryState } from "../../../lib/expiryAlerts";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { drainStorageDeletions } from "../../../lib/storageDeletionServer";
import { loadYachtCrew } from "../../../lib/yachtCrewServer";
import {
  authenticateYachtOwner,
  logYachtFailure,
  yachtNotFound,
} from "../../../lib/yachtOwnerServer";
import {
  saveYachtWorkspace,
  yachtCards,
} from "../../../lib/yachtWorkspaceServer";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** One yacht and what needs the captain's attention on it. */
export async function GET(request: Request, context: RouteContext) {
  const owner = await authenticateYachtOwner(
    request,
    (await context.params).id,
  );
  if ("response" in owner) return owner.response;
  const { service, yacht } = owner;

  const requestedDay = new URL(request.url).searchParams.get("today");
  const today = isCalendarDay(requestedDay)
    ? requestedDay
    : new Date().toISOString().slice(0, 10);
  // Noon keeps the captain's day the same wherever this runs.
  const papersOn = new Date(`${today}T12:00:00`);
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const countChecklists = () =>
    service
      .from("yacht_checklists")
      .select("id", { count: "exact", head: true })
      .eq("yacht_id", yacht.id);

  try {
    const [cards, crew, waiting, open, late, finished, documents] =
      await Promise.all([
        yachtCards(service, [yacht]),
        loadYachtCrew(service, yacht.id),
        service
          .from("crew_invitations")
          .select("id", { count: "exact", head: true })
          .eq("yacht_id", yacht.id)
          .eq("status", "pending")
          .gt("expires_at", now.toISOString()),
        countChecklists().eq("status", "open"),
        countChecklists().eq("status", "open").lt("due_date", today),
        countChecklists().eq("status", "completed").gte("completed_at", dayAgo),
        service
          .from("yacht_documents")
          .select("expiry_date")
          .eq("yacht_id", yacht.id),
      ]);
    for (const result of [waiting, open, late, finished, documents]) {
      if (result.error) throw result.error;
    }

    const expiries = (documents.data || []).map((document) =>
      expiryState(document.expiry_date as string | null, papersOn),
    );
    const crewPapers = crew.map((member) =>
      worstExpiryState(member.papers, papersOn),
    );
    return privateNextResponse.json({
      ok: true,
      yacht: cards[0],
      summary: {
        crew: crew.length,
        crewWithExpiredPapers: crewPapers.filter((state) => state === "expired")
          .length,
        crewWithExpiringPapers: crewPapers.filter((state) => state === "soon")
          .length,
        waitingInvitations: waiting.count || 0,
        openChecklists: open.count || 0,
        lateChecklists: late.count || 0,
        finishedChecklists: finished.count || 0,
        documents: expiries.length,
        expiredDocuments: expiries.filter((state) => state === "expired")
          .length,
        expiringDocuments: expiries.filter((state) => state === "soon").length,
      },
    });
  } catch (error) {
    logYachtFailure("yacht_overview_failed", error, yacht.id);
    return apiFailure("This yacht could not be loaded. Please try again.", 500);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  return saveYachtWorkspace(request, (await context.params).id);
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
