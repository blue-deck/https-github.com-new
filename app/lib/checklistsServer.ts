import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isCanonicalUuid } from "./activeBearerClaims";
import {
  checklistFrequency,
  checklistStorageMonths,
  completeChecklistsPerRequest,
  type ChecklistRecord,
  type ChecklistTaskRecord,
  type FinishedChecklist,
} from "./checklists";
import { photoLink } from "./photoLinksServer";
import { parsePrivateStorageReference } from "./privateStorageUrls";
import { resolveSupabaseUrl } from "./supabaseConfig";

type Row = Record<string, unknown>;

/**
 * Whose checklists are read, with full permissions: the caller must have
 * checked that the member may see all of these yachts.
 */
export type ChecklistScope = {
  yachtIds: readonly string[];
  assigneeId?: string;
};

const pageSize = 1000;
const taskPhotoBucket = "task-photos";
const finishedColumns = "id,yacht_id,title,assigned_to,created_at,completed_at";
const checklistColumns =
  "id,yacht_id,title,department,checklist_type,assigned_to,status,created_at,completed_at,due_date,items,recurrence_enabled,recurring_from,recurrence_period";
const taskColumns =
  "yacht_checklist_items(id,task_text,completed,completed_at,completed_by,note,created_at)";

function inScope(
  service: SupabaseClient,
  { yachtIds, assigneeId }: ChecklistScope,
  columns: string,
  options?: { count: "exact"; head: true },
) {
  const query = service
    .from("yacht_checklists")
    .select(columns, options)
    .in("yacht_id", yachtIds);
  return assigneeId ? query.eq("assigned_to", assigneeId) : query;
}

type ChecklistQuery = ReturnType<typeof inScope>;

// The first checklist of a series stays as the pattern for the next ones, but
// finished work leaves the screen after the storage period.
function storageStart() {
  const start = new Date();
  start.setUTCMonth(start.getUTCMonth() - checklistStorageMonths);
  return start.toISOString();
}

function finished(query: ChecklistQuery) {
  return query
    .eq("status", "completed")
    .or(`completed_at.is.null,completed_at.gte.${storageStart()}`);
}

/** One answer of the database has at most 1000 rows. */
async function allRows(select: () => ChecklistQuery, newestBy: string) {
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await select()
      .order(newestBy, { ascending: false })
      .order("id")
      .range(rows.length, rows.length + pageSize - 1);
    if (error) throw error;
    const page = (data || []) as unknown as Row[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

function open(query: ChecklistQuery) {
  return query.or("status.neq.completed,status.is.null");
}

/** What still has to be done. */
export async function loadOpenChecklists(
  service: SupabaseClient,
  scope: ChecklistScope,
): Promise<ChecklistRecord[]> {
  if (!scope.yachtIds.length) return [];
  const rows = await allRows(
    () => open(inScope(service, scope, `${checklistColumns},${taskColumns}`)),
    "created_at",
  );
  return toChecklistRecords(service, rows);
}

/** The newest copy of every checklist that keeps repeating on a yacht. */
export async function loadRepeatingChecklists(
  service: SupabaseClient,
  yachtId: string,
): Promise<ChecklistRecord[]> {
  const newest = await service.rpc("bluedeck_newest_repeating_checklists", {
    p_yacht_id: yachtId,
  });
  if (newest.error) throw newest.error;
  const ids = distinct(Array.isArray(newest.data) ? newest.data : []);
  if (!ids.length) return [];
  const { data, error } = await inScope(
    service,
    { yachtIds: [yachtId] },
    checklistColumns,
  )
    .in("id", ids)
    .order("title");
  if (error) throw error;
  return toChecklistRecords(service, (data || []) as unknown as Row[]);
}

/** Finished work, the latest first, with what a list shows of it. */
export async function loadFinishedChecklists(
  service: SupabaseClient,
  scope: ChecklistScope,
): Promise<FinishedChecklist[]> {
  if (!scope.yachtIds.length) return [];
  const rows = await allRows(
    () => finished(inScope(service, scope, finishedColumns)),
    "completed_at",
  );
  const names = await loadNames(service, rows);
  return rows.map((row) => ({
    id: text(row.id),
    yachtId: text(row.yacht_id),
    yachtName: names.yachts.get(text(row.yacht_id))?.name || "",
    title: text(row.title) || "Checklist",
    assigneeName: names.crew.get(text(row.assigned_to)) || "",
    createdAt: text(row.created_at),
    completedAt: text(row.completed_at) || null,
  }));
}

export function countOpenChecklists(
  service: SupabaseClient,
  scope: ChecklistScope,
) {
  return countChecklists(service, scope, open);
}

export function countFinishedChecklists(
  service: SupabaseClient,
  scope: ChecklistScope,
) {
  return countChecklists(service, scope, finished);
}

async function countChecklists(
  service: SupabaseClient,
  scope: ChecklistScope,
  which: (query: ChecklistQuery) => ChecklistQuery,
) {
  if (!scope.yachtIds.length) return 0;
  const { count, error } = await which(
    inScope(service, scope, "id", { count: "exact", head: true }),
  );
  if (error) throw error;
  return count || 0;
}

/** These checklists with their tasks and temporary links to the photos. */
export async function loadCompleteChecklists(
  service: SupabaseClient,
  scope: ChecklistScope,
  checklistIds: readonly string[],
): Promise<ChecklistRecord[]> {
  if (!scope.yachtIds.length || !checklistIds.length) return [];
  const { data, error } = await inScope(
    service,
    scope,
    `${checklistColumns},${taskColumns}`,
  ).in("id", checklistIds);
  if (error) throw error;
  const oldest = Date.parse(storageStart());
  const rows = ((data || []) as unknown as Row[]).filter(
    (row) =>
      text(row.status).toLowerCase() !== "completed" ||
      !text(row.completed_at) ||
      Date.parse(text(row.completed_at)) >= oldest,
  );
  const checklists = await toChecklistRecords(service, rows);
  for (const { tasks, yachtId } of checklists) {
    for (const task of tasks) {
      task.beforePhoto = taskPhotoLink(task.beforePhotoPath, yachtId);
      task.afterPhoto = taskPhotoLink(task.afterPhotoPath, yachtId);
    }
  }
  return checklists;
}

/** The photos of a task are in the folder of its yacht and nowhere else. */
function taskPhotoLink(value: unknown, yachtId: string) {
  const photo = parsePrivateStorageReference(
    {
      value,
      defaultBucket: taskPhotoBucket,
      allowedBuckets: [taskPhotoBucket],
      expectedPathOwner: yachtId,
    },
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  );
  return photoLink(taskPhotoBucket, photo?.path);
}

/** Reads ?ids= of an address: a few checklists, or null when it is wrong. */
export function requestedChecklistIds(request: Request) {
  const value = new URL(request.url).searchParams.get("ids");
  if (value === null) return [];
  const ids = value.toLowerCase().split(",");
  return ids.length <= completeChecklistsPerRequest &&
    ids.every(isCanonicalUuid)
    ? ids
    : null;
}

async function toChecklistRecords(service: SupabaseClient, rows: Row[]) {
  if (!rows.length) return [];
  const names = await loadNames(service, rows);
  return rows.map((row) => toChecklistRecord(row, names));
}

type Names = {
  accounts: Map<string, string>;
  crew: Map<string, string>;
  yachts: Map<string, { name: string; ownerId: string }>;
  repeatingRoots: Set<string>;
};

async function loadNames(service: SupabaseClient, rows: Row[]): Promise<Names> {
  const yachtIds = distinct(rows.map((row) => row.yacht_id));
  const crewIds = distinct(rows.map((row) => row.assigned_to));
  const rootIds = distinct(rows.map((row) => row.recurring_from));

  const [yachts, crew, roots] = await Promise.all([
    yachtIds.length
      ? service.from("yachts").select("id,name,owner_id").in("id", yachtIds)
      : null,
    crewIds.length
      ? service
          .from("crew_profiles")
          .select("id,user_id,full_name")
          .in("id", crewIds)
      : null,
    rootIds.length
      ? service
          .from("yacht_checklists")
          .select("id")
          .in("id", rootIds)
          .eq("recurrence_enabled", true)
      : null,
  ]);
  for (const result of [yachts, crew, roots]) {
    if (result?.error) throw result.error;
  }

  const accountIds = distinct([
    ...(yachts?.data || []).map((yacht) => yacht.owner_id),
    ...rows.flatMap((row) => taskRows(row).map((task) => task.completed_by)),
  ]);
  const accounts = await loadAccountNames(service, accountIds);
  for (const profile of crew?.data || []) {
    const name = text(profile.full_name);
    if (name && profile.user_id) accounts.set(profile.user_id, name);
  }

  return {
    accounts,
    crew: new Map(
      (crew?.data || []).map((profile) => [
        profile.id as string,
        text(profile.full_name),
      ]),
    ),
    yachts: new Map(
      (yachts?.data || []).map((yacht) => [
        yacht.id as string,
        { name: text(yacht.name), ownerId: text(yacht.owner_id) },
      ]),
    ),
    repeatingRoots: new Set(
      (roots?.data || []).map((root) => root.id as string),
    ),
  };
}

/** Account ids mean nothing to people; everybody is shown by name. */
export async function loadAccountNames(
  service: SupabaseClient,
  accountIds: readonly string[],
) {
  const names = new Map<string, string>();
  for (let offset = 0; offset < accountIds.length; offset += 100) {
    const { data, error } = await service
      .from("profiles")
      .select("id,full_name")
      .in("id", accountIds.slice(offset, offset + 100));
    if (error) throw error;
    for (const profile of data || []) {
      const name = text(profile.full_name);
      if (name) names.set(profile.id as string, name);
    }
  }
  return names;
}

function toChecklistRecord(row: Row, names: Names): ChecklistRecord {
  const items = isRecord(row.items) ? row.items : {};
  const yacht = names.yachts.get(text(row.yacht_id));
  const rootId = text(row.recurring_from);
  return {
    id: text(row.id),
    seriesId: rootId || text(row.id),
    yachtId: text(row.yacht_id),
    yachtName: yacht?.name || "",
    title: text(row.title) || "Checklist",
    department: text(row.department),
    type: text(row.checklist_type),
    assigneeId: text(row.assigned_to),
    assigneeName: names.crew.get(text(row.assigned_to)) || "",
    senderName: names.accounts.get(yacht?.ownerId || "") || "",
    completed: text(row.status).toLowerCase() === "completed",
    createdAt: text(row.created_at),
    completedAt: text(row.completed_at) || null,
    dueDate: text(row.due_date) || null,
    frequency: checklistFrequency(items.frequency),
    repeating:
      row.recurrence_enabled === true || names.repeatingRoots.has(rootId),
    repeatedCopy: Boolean(text(row.recurrence_period)),
    captainNote: text(items.captain_note),
    returnedNote: text(items.returned_note),
    returnedAt: text(items.returned_at) || null,
    tasks: taskRows(row)
      .sort((first, second) =>
        text(first.created_at).localeCompare(text(second.created_at)),
      )
      .map((task) => toTaskRecord(task, names)),
  };
}

function toTaskRecord(task: Row, names: Names): ChecklistTaskRecord {
  const note = parseNote(task.note);
  const nested = isRecord(note.photos) ? note.photos : {};
  const completedBy = text(task.completed_by);
  return {
    id: text(task.id),
    text: text(task.task_text),
    completed: task.completed === true,
    completedAt: text(task.completed_at) || null,
    completedByName: completedBy
      ? isCanonicalUuid(completedBy)
        ? names.accounts.get(completedBy) || null
        : completedBy
      : null,
    beforePhoto: "",
    afterPhoto: "",
    beforePhotoPath: text(note.before_photo_url) || text(nested.before),
    afterPhotoPath: text(note.after_photo_url) || text(nested.after),
  };
}

function taskRows(row: Row): Row[] {
  return Array.isArray(row.yacht_checklist_items)
    ? row.yacht_checklist_items.filter(isRecord)
    : [];
}

function parseNote(value: unknown): Row {
  if (isRecord(value)) return value;
  if (typeof value !== "string" || !value.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return isRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function distinct(values: unknown[]) {
  return [
    ...new Set(values.map(text).filter((value) => isCanonicalUuid(value))),
  ];
}

function isRecord(value: unknown): value is Row {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
