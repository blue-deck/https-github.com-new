import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { localDay } from "./checklists";
import {
  countFinishedChecklists,
  countOpenChecklists,
  loadAccountNames,
  loadOpenChecklists,
  type ChecklistScope,
} from "./checklistsServer";
import type {
  CrewBoardings,
  CrewInvitation,
  CrewPastYacht,
  CrewWorkspace,
  CrewYacht,
} from "./crewWorkspace";
import { ownedYachtColumns, type OwnedYacht } from "./yachtAccessServer";
import { isServiceDue } from "./yachtCare";
import { loadStandingServices } from "./yachtCareServer";
import { yachtCards } from "./yachtCards";
import { loadOwnWork } from "./yachtWorkServer";

type Row = Record<string, unknown>;

export type OwnCrewProfile = { id: string; crewId: string; name: string };

/** The one crew profile that belongs to this account, if there is one. */
export async function loadOwnCrewProfile(
  service: SupabaseClient,
  userId: string,
): Promise<OwnCrewProfile | null> {
  const { data, error } = await service
    .from("crew_profiles")
    .select("id,public_crew_id,full_name")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data
    ? {
        id: data.id as string,
        crewId: text(data.public_crew_id),
        name: text(data.full_name),
      }
    : null;
}

/** The yachts somebody works on or worked on, and waiting invitations. */
export async function loadBoardings(
  service: SupabaseClient,
  userId: string,
): Promise<CrewBoardings> {
  return (await board(service, userId)).boardings;
}

export async function loadCrewWorkspace(
  service: SupabaseClient,
  userId: string,
): Promise<CrewWorkspace> {
  const { profileId, active, boardings } = await board(service, userId);
  if (!profileId) {
    return {
      ...boardings,
      checklists: [],
      finishedChecklists: 0,
      work: [],
      services: [],
    };
  }
  const scope = checklistScope(profileId, active);
  const [checklists, finishedChecklists, given] = await Promise.all([
    loadOpenChecklists(service, scope),
    countFinishedChecklists(service, scope),
    loadWorkEverywhere(service, userId, profileId, active),
  ]);
  return { ...boardings, checklists, finishedChecklists, ...given };
}

async function board(service: SupabaseClient, userId: string) {
  const [profile, invitations] = await Promise.all([
    loadOwnCrewProfile(service, userId),
    loadOwnInvitations(service, userId),
  ]);
  const memberships = profile ? await loadMemberships(service, profile.id) : [];
  const active = memberships.filter((row) => row.status === "active");
  const boardings: CrewBoardings = {
    crewId: profile?.crewId ?? null,
    name: profile?.name ?? "",
    invitations,
    yachts: await loadCrewYachts(service, active),
    pastYachts: memberships.flatMap(toPastYacht),
  };
  return { profileId: profile?.id, active, boardings };
}

/**
 * Work and maintenance given to this member on every yacht they are on; a
 * captain also has the own ones.
 */
async function loadWorkEverywhere(
  service: SupabaseClient,
  userId: string,
  profileId: string,
  active: Row[],
): Promise<Pick<CrewWorkspace, "work" | "services">> {
  const own = await service
    .from("yachts")
    .select("id,name")
    .eq("owner_id", userId)
    .limit(100);
  if (own.error) throw own.error;
  const names = new Map<string, string>([
    ...active.map((row): [string, string] => [
      text(row.yacht_id),
      text((row.yachts as { name?: unknown } | null)?.name),
    ]),
    ...(own.data || []).map((row): [string, string] => [
      text(row.id),
      text(row.name),
    ]),
  ]);
  const [work, services] = await Promise.all([
    loadOwnWork(service, profileId, [...names.keys()]),
    loadStandingServices(service, { profileId }),
  ]);
  const named = <T extends { yachtId: string }>(entry: T) => ({
    ...entry,
    yachtName: names.get(entry.yachtId) || "",
  });
  const today = localDay();
  return {
    work: work.map(named),
    services: services.filter((entry) => isServiceDue(entry, today)).map(named),
  };
}

/** How much waits for somebody, on all yachts together. */
export async function countOwnTasks(
  service: SupabaseClient,
  crewProfileId: string,
) {
  const active = (await loadMemberships(service, crewProfileId)).filter(
    (row) => row.status === "active",
  );
  const [checklists, services, work] = await Promise.all([
    countOpenChecklists(service, checklistScope(crewProfileId, active)),
    loadStandingServices(service, { profileId: crewProfileId }),
    service
      .from("yacht_work_orders")
      .select("id", { count: "exact", head: true })
      .eq("assigned_to", crewProfileId)
      .neq("status", "done"),
  ]);
  if (work.error) throw work.error;
  const today = localDay();
  const due = services.filter((entry) => isServiceDue(entry, today));
  return checklists + due.length + (work.count || 0);
}

/** Checklists stay with the yacht once somebody has left it. */
function checklistScope(
  crewProfileId: string,
  activeMemberships: Row[],
): ChecklistScope {
  return {
    assigneeId: crewProfileId,
    yachtIds: activeMemberships.map((row) => text(row.yacht_id)),
  };
}

/** The checklists this account may see as a crew member. */
export async function loadOwnChecklistScope(
  service: SupabaseClient,
  userId: string,
): Promise<ChecklistScope> {
  const profile = await loadOwnCrewProfile(service, userId);
  if (!profile) return { yachtIds: [] };
  const memberships = await loadMemberships(service, profile.id);
  return checklistScope(
    profile.id,
    memberships.filter((row) => row.status === "active"),
  );
}

/** Invitations waiting for this account, whoever sent them. */
export async function loadOwnInvitations(
  service: SupabaseClient,
  userId: string,
): Promise<CrewInvitation[]> {
  const { data, error } = await service.rpc("bluedeck_list_crew_invitations", {
    p_user_id: userId,
  });
  if (error) throw error;
  return ((data || []) as Row[]).map((row) => ({
    token: text(row.token),
    yachtName: text(row.yacht_name),
    captainName: text(row.captain_name),
    position: text(row.position),
    department: text(row.department),
    expiresAt: text(row.expires_at),
  }));
}

async function loadMemberships(service: SupabaseClient, crewProfileId: string) {
  const { data, error } = await service
    .from("yacht_crew_memberships")
    .select(
      "id,yacht_id,position,department,status,start_date,end_date,created_at,yachts(name)",
    )
    .eq("crew_profile_id", crewProfileId)
    .in("status", ["active", "inactive"])
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data || []) as unknown as Row[];
}

async function loadCrewYachts(
  service: SupabaseClient,
  memberships: Row[],
): Promise<CrewYacht[]> {
  const yachtIds = memberships.map((row) => text(row.yacht_id));
  if (!yachtIds.length) return [];
  const [yachts, documents] = await Promise.all([
    service.from("yachts").select(ownedYachtColumns).in("id", yachtIds),
    service
      .from("yacht_documents")
      .select("yacht_id")
      .in("yacht_id", yachtIds)
      .eq("visibility", "crew"),
  ]);
  if (yachts.error) throw yachts.error;
  if (documents.error) throw documents.error;

  const rows = (yachts.data || []) as unknown as OwnedYacht[];
  const cards = yachtCards(rows);
  const captains = await loadAccountNames(service, [
    ...new Set(rows.map((row) => row.owner_id)),
  ]);
  return memberships.flatMap((membership) => {
    const yachtId = text(membership.yacht_id);
    const yacht = rows.find((row) => row.id === yachtId);
    const card = cards.find((item) => item.id === yachtId);
    if (!yacht || !card) return [];
    return [
      {
        yachtId,
        name: card.name,
        photoUrl: card.photoUrl,
        captainName: captains.get(yacht.owner_id) || "",
        position: text(membership.position),
        department: text(membership.department),
        since: startOf(membership),
        sharedDocuments: (documents.data || []).filter(
          (document) => document.yacht_id === yachtId,
        ).length,
      },
    ];
  });
}

function toPastYacht(row: Row): CrewPastYacht[] {
  const yacht = row.yachts as { name?: unknown } | null;
  if (row.status !== "inactive" || !yacht) return [];
  return [
    {
      yachtId: text(row.yacht_id),
      name: text(yacht.name),
      position: text(row.position),
      since: startOf(row),
      until: text(row.end_date) || null,
    },
  ];
}

function startOf(membership: Row) {
  return (
    text(membership.start_date) ||
    text(membership.created_at).slice(0, 10) ||
    null
  );
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
