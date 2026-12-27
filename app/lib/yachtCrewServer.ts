import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isCalendarDay } from "./checklists";
import type {
  CrewPaper,
  YachtCrewMember,
  YachtInvitation,
  YachtInvitationAccess,
} from "./yachtCrew";

type Row = Record<string, unknown>;

const memberColumns =
  "id,crew_profile_id,position,department,start_date,created_at," +
  "crew_profiles(id,full_name,public_crew_id,current_position,email,phone,nationality)";

const answeredInvitationDays = 30;
const neverExpires = "9999-12-31";

/** Everybody on board. The caller has checked that the captain is asking. */
export async function loadYachtCrew(
  service: SupabaseClient,
  yachtId: string,
): Promise<YachtCrewMember[]> {
  const { data, error } = await service
    .from("yacht_crew_memberships")
    .select(memberColumns)
    .eq("yacht_id", yachtId)
    .eq("status", "active")
    .order("created_at", { ascending: true });
  if (error) throw error;
  const rows = (data || []) as unknown as Row[];
  const papers = await loadCrewPapers(
    service,
    rows.map((row) => text(row.crew_profile_id)),
  );
  return rows.flatMap((row) => {
    const profile = isRecord(row.crew_profiles) ? row.crew_profiles : null;
    if (!profile) return [];
    return [
      {
        membershipId: text(row.id),
        crewProfileId: text(row.crew_profile_id),
        name: text(profile.full_name) || text(profile.public_crew_id),
        crewId: text(profile.public_crew_id),
        position: text(row.position) || text(profile.current_position),
        department: text(row.department),
        since:
          text(row.start_date) || text(row.created_at).slice(0, 10) || null,
        email: text(profile.email),
        phone: text(profile.phone),
        nationality: text(profile.nationality),
        papers: papers.get(text(row.crew_profile_id)) || [],
      },
    ];
  });
}

/**
 * Until when the papers of these crew members are valid. A crew member shares
 * the papers they show on their CV; their files stay private. Of a paper that
 * was renewed as a new entry only the latest date counts.
 */
export async function loadCrewPapers(
  service: SupabaseClient,
  crewProfileIds: readonly string[],
): Promise<Map<string, CrewPaper[]>> {
  const papers = new Map<string, CrewPaper[]>();
  // One answer of the database has at most 1000 rows; ten people stay below.
  const groups: string[][] = [];
  for (let start = 0; start < crewProfileIds.length; start += 10) {
    groups.push(crewProfileIds.slice(start, start + 10));
  }
  const answers = await Promise.all(
    groups.map((group) =>
      service
        .from("crew_documents")
        .select("crew_profile_id,document_type,expiry_date,no_expiry")
        .in("crew_profile_id", group)
        .eq("show_on_cv", true)
        .order("expiry_date", { ascending: false }),
    ),
  );
  for (const { error } of answers) if (error) throw error;

  const latest = new Map<string, CrewPaper & { profileId: string }>();
  for (const row of answers.flatMap(
    ({ data }) => (data || []) as unknown as Row[],
  )) {
    const profileId = text(row.crew_profile_id);
    const name = text(row.document_type);
    const expiryDate =
      row.no_expiry === true
        ? neverExpires
        : text(row.expiry_date).slice(0, 10);
    if (!name || !isCalendarDay(expiryDate)) continue;
    const key = `${profileId}:${name.toLowerCase()}`;
    if ((latest.get(key)?.expiryDate || "") < expiryDate) {
      latest.set(key, { profileId, name, expiryDate });
    }
  }
  for (const { profileId, name, expiryDate } of [...latest.values()].sort(
    (first, second) => first.expiryDate.localeCompare(second.expiryDate),
  )) {
    if (expiryDate === neverExpires) continue;
    papers.set(profileId, [
      ...(papers.get(profileId) || []),
      { name, expiryDate },
    ]);
  }
  return papers;
}

/**
 * Invitations that still need the captain: waiting ones, and for a month the
 * ones that ran out or were declined. Somebody who is on board by now, or who
 * was invited again, is left out.
 */
export async function loadYachtInvitations(
  service: SupabaseClient,
  yachtId: string,
  activeCrewProfileIds: ReadonlySet<string>,
  now = Date.now(),
): Promise<YachtInvitation[]> {
  const { data, error } = await service
    .from("crew_invitations")
    .select(
      "id,crew_profile_id,public_crew_id,invited_email,position,department,status,invite_link,created_at,expires_at,declined_at",
    )
    .eq("yacht_id", yachtId)
    .in("status", ["pending", "expired", "declined", "revoked", "accepted"])
    .order("created_at", { ascending: false })
    .limit(400);
  if (error) throw error;

  const seenRecipients = new Set<string>();
  const invitations: YachtInvitation[] = [];
  for (const row of (data || []) as unknown as Row[]) {
    const recipient = text(row.public_crew_id) || text(row.invited_email);
    const key = recipient.toLowerCase();
    if (!recipient || seenRecipients.has(key)) continue;
    seenRecipients.add(key);

    const stored = text(row.status).toLowerCase();
    const expired = Date.parse(text(row.expires_at)) <= now;
    const status =
      stored === "pending" ? (expired ? "expired" : "pending") : stored;
    if (!["pending", "expired", "declined"].includes(status)) continue;
    if (activeCrewProfileIds.has(text(row.crew_profile_id))) continue;
    if (status !== "pending") {
      const closedAt = Date.parse(
        text(status === "declined" ? row.declined_at : row.expires_at),
      );
      const month = answeredInvitationDays * 24 * 60 * 60 * 1000;
      if (!Number.isFinite(closedAt) || now - closedAt > month) continue;
    }

    invitations.push({
      id: text(row.id),
      status: status as YachtInvitation["status"],
      recipient,
      position: text(row.position),
      department: text(row.department),
      link: status === "pending" ? text(row.invite_link) || null : null,
      createdAt: text(row.created_at),
      expiresAt: text(row.expires_at),
    });
  }
  return invitations;
}

/** A captain can invite crew unless an administrator paused them. */
export async function loadInvitationAccess(
  service: SupabaseClient,
  ownerId: string,
): Promise<YachtInvitationAccess> {
  const { data, error } = await service
    .from("employer_access")
    .select("yacht_id")
    .eq("user_id", ownerId)
    .in("status", ["suspended", "rejected"])
    .limit(1);
  if (error) throw error;
  return data?.length ? "paused" : "open";
}

function isRecord(value: unknown): value is Row {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
