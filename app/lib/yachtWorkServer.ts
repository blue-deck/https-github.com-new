import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isCanonicalUuid } from "./activeBearerClaims";
import { isCalendarDay } from "./checklists";
import { loadAccountNames } from "./checklistsServer";
import { apiFailure } from "./memberRequestServer";
import { photoLink } from "./photoLinksServer";
import type { OwnedYacht, YachtMember } from "./yachtAccessServer";
import { yachtDepartments } from "./yachtOperations";
import {
  maximumWorkDetails,
  maximumWorkNote,
  maximumWorkPlace,
  maximumWorkTitle,
  workKinds,
  workPriorities,
  workStatuses,
  type WorkNote,
  type WorkOrder,
  type WorkOrderDetail,
  type YachtPerson,
} from "./yachtWork";

type Row = Record<string, unknown>;
type Problem = { problem: string; code: string };

/** An entry as the database keeps it; only what was sent is there. */
type WorkFields = {
  kind?: string;
  title?: string;
  details?: string;
  department?: string;
  place?: string;
  priority?: string;
  status?: string;
  outcome?: string;
  assigned_to?: string | null;
  due_date?: string | null;
};

const orderColumns =
  "id,yacht_id,number,kind,title,department,place,priority,status,assigned_to,due_date,created_at,done_at";
const detailColumns = `${orderColumns},details,outcome,created_by,done_by`;
const openLimit = 1000;
export const finishedPageSize = 50;

/**
 * Checks what somebody changed about an entry. Only that is sent: the rest may
 * have been changed on another device in the meantime.
 */
export function readWorkChange(
  value: Record<string, unknown>,
): WorkFields | Problem {
  const fields: WorkFields = {};
  const wrong = {
    problem: "The request is not valid.",
    code: "invalid_request",
  };
  for (const [field, known] of [
    ["kind", workKinds],
    ["priority", workPriorities],
    ["status", workStatuses],
    ["department", ["", ...yachtDepartments]],
  ] as const) {
    if (!(field in value)) continue;
    const answer = (known as readonly string[]).find(
      (item) => item === value[field],
    );
    if (answer === undefined) return wrong;
    fields[field] = answer;
  }
  if ("title" in value) {
    const title = text(value.title);
    if (!title || title.length > maximumWorkTitle) {
      return {
        problem: "Say in a few words what it is.",
        code: "invalid_title",
      };
    }
    fields.title = title;
  }
  for (const [field, longest] of [
    ["details", maximumWorkDetails],
    ["place", maximumWorkPlace],
    ["outcome", maximumWorkNote],
  ] as const) {
    if (!(field in value)) continue;
    const written = text(value[field]);
    if (written.length > longest) {
      return { problem: "This text is too long.", code: "text_too_long" };
    }
    fields[field] = written;
  }
  if ("dueDate" in value) {
    const { dueDate } = value;
    if (dueDate !== null && !isCalendarDay(dueDate)) {
      return { problem: "Choose a valid date.", code: "invalid_date" };
    }
    fields.due_date = dueDate;
  }
  if ("personId" in value) {
    const { personId } = value;
    if (
      personId &&
      !(typeof personId === "string" && isCanonicalUuid(personId))
    ) {
      return wrong;
    }
    fields.assigned_to = (personId as string) || null;
  }
  return fields;
}

/** A new entry needs to say what it is; everything else can follow. */
export function readNewWork(value: Record<string, unknown>) {
  const { kind = "defect", title = "", status, outcome, ...rest } = value;
  void status;
  void outcome;
  return readWorkChange({ ...rest, kind, title });
}

/** Why the database left everything as it was. */
export function workFailure(reason: unknown) {
  switch (reason) {
    case "not_allowed":
      return apiFailure(
        "Only the captain or whoever wrote this can change it.",
        403,
        "not_allowed",
      );
    case "person_left":
      return apiFailure(
        "This person is no longer on board.",
        409,
        "person_left",
      );
    case "limit":
      return apiFailure(
        "There is no room for more. Delete something first.",
        409,
        "limit",
      );
    default:
      return apiFailure("This entry no longer exists.", 404, "work_not_found");
  }
}

/** Everybody on board, the captain first. Work can be given to each of them. */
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
  }));
  return captain.data
    ? [
        {
          profileId: text(captain.data.id),
          name: text(captain.data.full_name),
          position: text(captain.data.current_position),
        },
        ...people,
      ]
    : people;
}

/** Places on this yacht that somebody has named, the most frequent first. */
export async function loadYachtPlaces(
  service: SupabaseClient,
  yachtId: string,
) {
  const { data, error } = await service
    .from("yacht_work_orders")
    .select("place")
    .eq("yacht_id", yachtId)
    .neq("place", "")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  const counts = new Map<string, number>();
  for (const { place } of data || []) {
    counts.set(place, (counts.get(place) || 0) + 1);
  }
  return [...counts]
    .sort((first, second) => second[1] - first[1])
    .slice(0, 30)
    .map(([place]) => place);
}

export async function loadOpenWork(
  service: SupabaseClient,
  yachtId: string,
): Promise<WorkOrder[]> {
  const { data, error } = await service
    .from("yacht_work_orders")
    .select(orderColumns)
    .eq("yacht_id", yachtId)
    .neq("status", "done")
    .order("number", { ascending: false })
    .limit(openLimit);
  if (error) throw error;
  return toWorkOrders(service, (data || []) as unknown as Row[]);
}

/** Finished work, the latest first; `before` is where the last page ended. */
export async function loadFinishedWork(
  service: SupabaseClient,
  yachtId: string,
  before: string | null,
): Promise<WorkOrder[]> {
  let query = service
    .from("yacht_work_orders")
    .select(orderColumns)
    .eq("yacht_id", yachtId)
    .eq("status", "done");
  if (before) query = query.lt("done_at", before);
  const { data, error } = await query
    .order("done_at", { ascending: false })
    .limit(finishedPageSize);
  if (error) throw error;
  return toWorkOrders(service, (data || []) as unknown as Row[]);
}

export async function countFinishedWork(
  service: SupabaseClient,
  yachtId: string,
) {
  const { count, error } = await service
    .from("yacht_work_orders")
    .select("id", { count: "exact", head: true })
    .eq("yacht_id", yachtId)
    .eq("status", "done");
  if (error) throw error;
  return count || 0;
}

/** Open work of one person on these yachts. */
export async function loadOwnWork(
  service: SupabaseClient,
  profileId: string,
  yachtIds: readonly string[],
): Promise<Array<WorkOrder & { yachtId: string }>> {
  if (!yachtIds.length) return [];
  const { data, error } = await service
    .from("yacht_work_orders")
    .select(orderColumns)
    .eq("assigned_to", profileId)
    .in("yacht_id", yachtIds)
    .neq("status", "done")
    .order("number", { ascending: false })
    .limit(openLimit);
  if (error) throw error;
  const rows = (data || []) as unknown as Row[];
  const orders = await toWorkOrders(service, rows);
  return orders.map((order, index) => ({
    ...order,
    yachtId: text(rows[index].yacht_id),
  }));
}

/** One entry with everything that was written about it, or null. */
export async function loadWorkOrder(
  { service, user, yacht, place }: YachtMember,
  workId: string,
): Promise<WorkOrderDetail | null> {
  const [order, photos, notes] = await Promise.all([
    service
      .from("yacht_work_orders")
      .select(detailColumns)
      .eq("id", workId)
      .eq("yacht_id", yacht.id)
      .maybeSingle(),
    service
      .from("yacht_record_photos")
      .select("id,path,stage,added_by,created_at")
      .eq("work_order_id", workId)
      .eq("yacht_id", yacht.id)
      .order("created_at", { ascending: true })
      .limit(50),
    service
      .from("yacht_work_notes")
      .select("id,kind,body,facts,created_by,created_at")
      .eq("work_order_id", workId)
      .order("created_at", { ascending: true })
      .limit(500),
  ]);
  for (const { error } of [order, photos, notes]) if (error) throw error;
  if (!order.data) return null;
  const row = order.data as unknown as Row;
  const noteRows = (notes.data || []) as unknown as Row[];

  const names = await loadNames(
    service,
    [row.created_by, row.done_by, ...noteRows.map((note) => note.created_by)],
    [row.assigned_to, ...noteRows.map(({ facts }) => (facts as Row).to)],
  );
  const isCaptain = place === "captain";
  const [first] = toRecords([row], names.profiles);
  return {
    ...first,
    details: text(row.details),
    outcome: text(row.outcome),
    createdBy: names.accounts.get(text(row.created_by)) || "",
    doneBy: names.accounts.get(text(row.done_by)) || "",
    photos: ((photos.data || []) as unknown as Row[]).map((photo) => ({
      id: text(photo.id),
      link: photoLink("yacht-records", text(photo.path)),
      stage: photo.stage === "after" ? "after" : "before",
      mayDelete: isCaptain || photo.added_by === user.id,
    })),
    notes: noteRows.map((note) => toNote(note, names)),
    mayEdit: isCaptain || row.created_by === user.id,
  };
}

function toNote(row: Row, names: Names): WorkNote {
  const kind = row.kind as WorkNote["kind"];
  const to = text((row.facts as Row | null)?.to);
  return {
    id: text(row.id),
    kind,
    text: text(row.body),
    to: kind === "person" && to ? names.profiles.get(to) || "" : to,
    by: names.accounts.get(text(row.created_by)) || "",
    at: text(row.created_at),
  };
}

async function toWorkOrders(service: SupabaseClient, rows: Row[]) {
  if (!rows.length) return [];
  const [names, photos] = await Promise.all([
    loadNames(
      service,
      [],
      rows.map((row) => row.assigned_to),
    ),
    loadFirstPhotos(
      service,
      rows.map((row) => text(row.id)),
    ),
  ]);
  return toRecords(rows, names.profiles, photos);
}

function toRecords(
  rows: Row[],
  profiles: Map<string, string>,
  photos = new Map<string, string>(),
): WorkOrder[] {
  return rows.map((row) => ({
    id: text(row.id),
    number: Number(row.number) || 0,
    kind: row.kind as WorkOrder["kind"],
    title: text(row.title),
    department: text(row.department),
    place: text(row.place),
    priority: row.priority as WorkOrder["priority"],
    status: row.status as WorkOrder["status"],
    dueDate: text(row.due_date) || null,
    personId: text(row.assigned_to),
    personName: profiles.get(text(row.assigned_to)) || "",
    createdAt: text(row.created_at),
    doneAt: text(row.done_at) || null,
    photo: photoLink("yacht-records", photos.get(text(row.id))),
  }));
}

/** The first photo of each entry stands for it in a list. */
async function loadFirstPhotos(service: SupabaseClient, workIds: string[]) {
  const first = new Map<string, string>();
  for (let start = 0; start < workIds.length; start += 80) {
    const { data, error } = await service
      .from("yacht_record_photos")
      .select("work_order_id,path")
      .in("work_order_id", workIds.slice(start, start + 80))
      .order("created_at", { ascending: true })
      .limit(1000);
    if (error) throw error;
    for (const { work_order_id: id, path } of data || []) {
      if (!first.has(id)) first.set(id, path);
    }
  }
  return first;
}

type Names = { accounts: Map<string, string>; profiles: Map<string, string> };

/** People by name: some records hold an account, others a crew profile. */
async function loadNames(
  service: SupabaseClient,
  accountIds: unknown[],
  profileIds: unknown[],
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

function distinct(values: unknown[]) {
  return [...new Set(values.map(text).filter((id) => isCanonicalUuid(id)))];
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
