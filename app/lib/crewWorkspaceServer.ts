import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  countFinishedChecklists,
  countOpenChecklists,
  loadAccountNames,
  loadOpenChecklists,
  type ChecklistScope,
} from "./checklistsServer";
import type {
  CrewInvitation,
  CrewPastYacht,
  CrewWorkspace,
  CrewYacht,
} from "./crewWorkspace";
import { ownedYachtColumns, type OwnedYacht } from "./yachtOwnerServer";
import { yachtCards } from "./yachtWorkspaceServer";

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

export async function loadCrewWorkspace(
  service: SupabaseClient,
  userId: string,
): Promise<CrewWorkspace> {
  const [profile, invitations] = await Promise.all([
    loadOwnCrewProfile(service, userId),
    loadOwnInvitations(service, userId),
  ]);
  if (!profile) {
    return {
      crewId: null,
      name: "",
      invitations,
      yachts: [],
      pastYachts: [],
      checklists: [],
      finishedChecklists: 0,
    };
  }

  const memberships = await loadMemberships(service, profile.id);
  const active = memberships.filter((row) => row.status === "active");
  const scope = checklistScope(profile.id, active);
  const [yachts, checklists, finishedChecklists] = await Promise.all([
    loadCrewYachts(service, active),
    loadOpenChecklists(service, scope),
    countFinishedChecklists(service, scope),
  ]);

  return {
    crewId: profile.crewId,
    name: profile.name,
    invitations,
    yachts,
    pastYachts: memberships.flatMap(toPastYacht),
    checklists,
    finishedChecklists,
  };
}

/** The yachts somebody is on, and how many checklists are open there. */
export async function loadDeckSummary(
  service: SupabaseClient,
  crewProfileId: string,
) {
  const active = (await loadMemberships(service, crewProfileId)).filter(
    (row) => row.status === "active",
  );
  return {
    yachts: active.map((row) => ({
      name: text((row.yachts as { name?: unknown } | null)?.name),
      position: text(row.position),
    })),
    toDo: await countOpenChecklists(
      service,
      checklistScope(crewProfileId, active),
    ),
  };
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

/** The membership that puts this person on board, or null. */
export async function loadActiveMembership(
  service: SupabaseClient,
  crewProfileId: string,
  yachtId: string,
) {
  const memberships = await loadMemberships(service, crewProfileId, yachtId);
  return memberships.find((row) => row.status === "active") || null;
}

async function loadMemberships(
  service: SupabaseClient,
  crewProfileId: string,
  yachtId?: string,
) {
  let query = service
    .from("yacht_crew_memberships")
    .select(
      "id,yacht_id,position,department,status,start_date,end_date,created_at,yachts(name)",
    )
    .eq("crew_profile_id", crewProfileId)
    .in("status", ["active", "inactive"]);
  if (yachtId) query = query.eq("yacht_id", yachtId);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data || []) as unknown as Row[];
}

export async function loadCrewYachts(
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
