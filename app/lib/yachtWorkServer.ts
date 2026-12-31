import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  day,
  needed,
  oneOf,
  person,
  readRecord,
  words,
  type RecordFields,
} from "./recordFields";
import { loadFirstPhotos, loadRecordPhotos } from "./recordPhotosServer";
import type { YachtMember } from "./yachtAccessServer";
import { yachtDepartments } from "./yachtOperations";
import { nextMonth } from "./yachtLogServer";
import { loadNames, text, type Names } from "./yachtPeopleServer";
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
} from "./yachtWork";

type Row = Record<string, unknown>;
const orderColumns =
  "id,yacht_id,number,kind,title,department,place,priority,status,assigned_to,due_date,created_at,done_at";
const detailColumns = `${orderColumns},details,outcome,created_by,done_by`;
const openLimit = 1000;
export const finishedPageSize = 50;

const newFields: RecordFields = {
  kind: needed(oneOf(workKinds)),
  title: needed(words(maximumWorkTitle)),
  details: words(maximumWorkDetails),
  department: oneOf(["", ...yachtDepartments]),
  place: words(maximumWorkPlace),
  priority: oneOf(workPriorities),
  personId: person,
  dueDate: day,
};
/** How far it is and what was done is said later. */
const changeFields: RecordFields = {
  ...newFields,
  status: oneOf(workStatuses),
  outcome: words(maximumWorkNote),
};

export const readNewWork = (value: Record<string, unknown>) =>
  readRecord(newFields, value, true);
export const readWorkChange = (value: Record<string, unknown>) =>
  readRecord(changeFields, value, false);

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

/** What was finished in one month, the first day first. */
export async function loadWorkOfMonth(
  service: SupabaseClient,
  yachtId: string,
  month: string,
): Promise<WorkOrder[]> {
  const { data, error } = await service
    .from("yacht_work_orders")
    .select(orderColumns)
    .eq("yacht_id", yachtId)
    .eq("status", "done")
    .gte("done_at", `${month}-01`)
    .lt("done_at", nextMonth(month))
    .order("done_at", { ascending: true })
    .limit(openLimit);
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
  member: YachtMember,
  workId: string,
): Promise<WorkOrderDetail | null> {
  const { service, user, yacht, place } = member;
  const [order, photos, notes] = await Promise.all([
    service
      .from("yacht_work_orders")
      .select(detailColumns)
      .eq("id", workId)
      .eq("yacht_id", yacht.id)
      .maybeSingle(),
    loadRecordPhotos(member, "work", [workId]),
    service
      .from("yacht_work_notes")
      .select("id,kind,body,facts,created_by,created_at")
      .eq("work_order_id", workId)
      .order("created_at", { ascending: true })
      .limit(500),
  ]);
  for (const { error } of [order, notes]) if (error) throw error;
  if (!order.data) return null;
  const row = order.data as unknown as Row;
  const noteRows = (notes.data || []) as unknown as Row[];

  const names = await loadNames(
    service,
    [row.created_by, row.done_by, ...noteRows.map((note) => note.created_by)],
    [row.assigned_to, ...noteRows.map(({ facts }) => (facts as Row).to)],
  );
  const [first] = toRecords([row], names.profiles);
  return {
    ...first,
    details: text(row.details),
    outcome: text(row.outcome),
    createdBy: names.accounts.get(text(row.created_by)) || "",
    doneBy: names.accounts.get(text(row.done_by)) || "",
    photos: photos.get(workId) || [],
    notes: noteRows.map((note) => toNote(note, names)),
    mayEdit: place === "captain" || row.created_by === user.id,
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
      "work",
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
    photo: photos.get(text(row.id)) || "",
  }));
}
