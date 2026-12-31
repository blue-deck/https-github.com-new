import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isCanonicalUuid } from "./activeBearerClaims";
import { loadAccountNames } from "./checklistsServer";
import type { OwnedYacht, YachtMember } from "./yachtAccessServer";
import type { RecordWriter, YachtPerson, YachtPlaceOf } from "./yachtRecords";

type Row = Record<string, unknown>;

/** Everybody on board, the captain first. */
export async function loadYachtPeople(
  service: SupabaseClient,
  yacht: OwnedYacht,
): Promise<YachtPerson[]> {
  const [captain, crew] = await Promise.all([
    service
      .from("crew_profiles")
      .select("id,full_name,current_position")
      .eq("user_id", yacht.owner_id)
      .maybeSingle(),
    service
      .from("yacht_crew_memberships")
      .select("crew_profile_id,position,crew_profiles(full_name)")
      .eq("yacht_id", yacht.id)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(500),
  ]);
  if (captain.error) throw captain.error;
  if (crew.error) throw crew.error;
  const people = ((crew.data || []) as unknown as Row[]).map((row) => ({
    profileId: text(row.crew_profile_id),
    name: text((row.crew_profiles as Row | null)?.full_name),
    position: text(row.position),
    isCaptain: false,
  }));
  return captain.data
    ? [
        {
          profileId: text(captain.data.id),
          name: text(captain.data.full_name),
          position: text(captain.data.current_position),
          isCaptain: true,
        },
        ...people,
      ]
    : people;
}

export type Names = {
  accounts: Map<string, string>;
  profiles: Map<string, string>;
};

/** People by name: some records hold an account, others a crew profile. */
export async function loadNames(
  service: SupabaseClient,
  accountIds: readonly unknown[],
  profileIds: readonly unknown[] = [],
): Promise<Names> {
  const profiles = new Map<string, string>();
  const wanted = distinct(profileIds);
  const [accounts, crew] = await Promise.all([
    loadAccountNames(service, distinct(accountIds)),
    wanted.length
      ? service.from("crew_profiles").select("id,full_name").in("id", wanted)
      : null,
  ]);
  if (crew?.error) throw crew.error;
  for (const { id, full_name: name } of crew?.data || []) {
    profiles.set(id, text(name));
  }
  return { accounts, profiles };
}

/** The names behind the marks every record carries. */
export function loadWriters(service: SupabaseClient, rows: readonly Row[]) {
  return loadNames(
    service,
    rows.flatMap((row) => [row.created_by, row.changed_by]),
  );
}

/** Who wrote a record. What is not shared belongs to its writer. */
export function writerOf(
  row: Row,
  { accounts }: Names,
  { user, place }: Pick<YachtMember, "user" | "place">,
  shared: boolean,
): RecordWriter {
  const owns = place === "captain" || row.created_by === user.id;
  const createdAt = text(row.created_at);
  const changedAt = text(row.changed_at);
  const wasChanged = Date.parse(changedAt) - Date.parse(createdAt) > 60_000;
  return {
    createdBy: accounts.get(text(row.created_by)) || "",
    createdAt,
    changedBy: wasChanged ? accounts.get(text(row.changed_by)) || "" : "",
    changedAt: wasChanged ? changedAt : "",
    mayEdit: shared || owns,
    mayDelete: owns,
  };
}

/** What every page of a yacht begins with. */
export function placeOfMember({
  yacht,
  profileId,
  place,
}: YachtMember): YachtPlaceOf {
  return {
    yacht: { id: yacht.id, name: yacht.name || "" },
    me: { profileId },
    isCaptain: place === "captain",
  };
}

export function distinct(values: readonly unknown[]) {
  return [...new Set(values.map(text).filter((id) => isCanonicalUuid(id)))];
}

export function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

/** The database sends exact numbers as text. */
export function number(value: unknown) {
  return value === null || value === undefined || value === ""
    ? null
    : Number(value);
}
