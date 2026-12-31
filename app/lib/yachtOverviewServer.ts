import "server-only";

import { checklistProgress } from "./checklists";
import { loadAccountNames, loadOpenChecklists } from "./checklistsServer";
import { expiryState, worstExpiryState } from "./expiryAlerts";
import type { YachtMember } from "./yachtAccessServer";
import { loadYachtCrew } from "./yachtCrewServer";
import type { YachtOverview } from "./yachtOverview";
import { loadOwnWork, loadYachtPeople } from "./yachtWorkServer";
import { yachtCards } from "./yachtCards";

const dayMilliseconds = 24 * 60 * 60 * 1000;

/** What there is on a yacht and what waits; `today` is the member's own day. */
export async function loadYachtOverview(
  member: YachtMember,
  today: string,
): Promise<YachtOverview> {
  const { service, yacht, place, membership } = member;
  const isCaptain = place === "captain";
  const [mine, work, shared, captain, people, names] = await Promise.all([
    loadMine(member),
    countWork(member, today),
    isCaptain ? 0 : countSharedDocuments(member),
    isCaptain ? loadCaptainSummary(member, today) : null,
    isCaptain ? null : loadYachtPeople(service, yacht),
    isCaptain ? null : loadAccountNames(service, [yacht.owner_id]),
  ]);
  return {
    yacht: yachtCards([yacht])[0],
    place,
    boarding: membership
      ? {
          membershipId: membership.id,
          captainName: names?.get(yacht.owner_id) || "",
          position: membership.position,
          department: membership.department,
          since: membership.since,
        }
      : null,
    mine,
    summary: {
      crew: captain ? captain.crew : people?.length || 0,
      ...work,
      documents: captain ? captain.documents : shared,
      captain: captain?.waits || null,
    },
  };
}

/** The checklists and the work of whoever asks. */
async function loadMine({ service, yacht, profileId, place }: YachtMember) {
  if (!profileId) return { checklists: [], work: [] };
  const [checklists, work] = await Promise.all([
    // A captain hands out checklists and has none.
    place === "captain"
      ? []
      : loadOpenChecklists(service, {
          yachtIds: [yacht.id],
          assigneeId: profileId,
        }),
    loadOwnWork(service, profileId, [yacht.id]),
  ]);
  return {
    checklists: checklists.map((checklist) => ({
      id: checklist.id,
      title: checklist.title,
      dueDate: checklist.dueDate,
      ...counted(checklistProgress(checklist)),
      sentBack: Boolean(checklist.returnedAt),
    })),
    work,
  };
}

const counted = ({ done, total }: { done: number; total: number }) => ({
  done,
  total,
});

async function countWork({ service, yacht }: YachtMember, today: string) {
  const { data, error } = await service
    .from("yacht_work_orders")
    .select("priority,due_date")
    .eq("yacht_id", yacht.id)
    .neq("status", "done")
    .limit(1000);
  if (error) throw error;
  const rows = data || [];
  return {
    openWork: rows.length,
    urgentWork: rows.filter(({ priority }) => priority === "urgent").length,
    lateWork: rows.filter(
      ({ due_date: day }) => typeof day === "string" && day < today,
    ).length,
  };
}

async function countSharedDocuments({ service, yacht }: YachtMember) {
  const { count, error } = await service
    .from("yacht_documents")
    .select("id", { count: "exact", head: true })
    .eq("yacht_id", yacht.id)
    .eq("visibility", "crew");
  if (error) throw error;
  return count || 0;
}

/** Crew, papers and checklists: what only the captain answers for. */
async function loadCaptainSummary(
  { service, yacht }: YachtMember,
  today: string,
) {
  // Noon keeps the captain's day the same wherever this runs.
  const papersOn = new Date(`${today}T12:00:00`);
  const now = Date.now();
  const countChecklists = () =>
    service
      .from("yacht_checklists")
      .select("id", { count: "exact", head: true })
      .eq("yacht_id", yacht.id);
  const [crew, waiting, open, late, finished, documents] = await Promise.all([
    loadYachtCrew(service, yacht.id),
    service
      .from("crew_invitations")
      .select("id", { count: "exact", head: true })
      .eq("yacht_id", yacht.id)
      .eq("status", "pending")
      .gt("expires_at", new Date(now).toISOString()),
    countChecklists().eq("status", "open"),
    countChecklists().eq("status", "open").lt("due_date", today),
    countChecklists()
      .eq("status", "completed")
      .gte("completed_at", new Date(now - dayMilliseconds).toISOString()),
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
  const crewPapers = crew.map((person) =>
    worstExpiryState(person.papers, papersOn),
  );
  const count = (states: string[], wanted: string) =>
    states.filter((state) => state === wanted).length;
  return {
    crew: crew.length,
    documents: expiries.length,
    waits: {
      crewWithExpiredPapers: count(crewPapers, "expired"),
      crewWithExpiringPapers: count(crewPapers, "soon"),
      waitingInvitations: waiting.count || 0,
      openChecklists: open.count || 0,
      lateChecklists: late.count || 0,
      finishedChecklists: finished.count || 0,
      expiredDocuments: count(expiries, "expired"),
      expiringDocuments: count(expiries, "soon"),
    },
  };
}
