import "server-only";

import {
  amount,
  day,
  links,
  needed,
  oneOf,
  time,
  words,
  type RecordFields,
} from "./recordFields";
import { isCanonicalUuid } from "./activeBearerClaims";
import { loadRecordPhotos } from "./recordPhotosServer";
import type { YachtMember } from "./yachtAccessServer";
import { maximumHours } from "./yachtCare";
import {
  drillKinds,
  logKinds,
  monthlyDrills,
  windDirections,
  type DrillKind,
  type EngineHours,
  type LogEntry,
  type LogKind,
} from "./yachtLog";
import { loadNames, number, text, writerOf } from "./yachtPeopleServer";

type Row = Record<string, unknown>;

/** What the hour meters showed: [{ id, name, hours }]. */
const engineHours = {
  read: (value: unknown) => {
    if (!Array.isArray(value) || value.length > 30) return undefined;
    const shown = value.map((entry) => {
      const { id, name, hours } = Object(entry) as Partial<EngineHours>;
      return typeof id === "string" &&
        isCanonicalUuid(id) &&
        typeof name === "string" &&
        name.length <= 120 &&
        typeof hours === "number" &&
        hours >= 0 &&
        hours <= maximumHours
        ? { id, name, hours: Number(hours.toFixed(1)) }
        : null;
    });
    return shown.includes(null) ? undefined : shown;
  },
};

export const logFields: RecordFields = {
  kind: needed(oneOf(logKinds)),
  day: needed(day),
  startsAt: time,
  endsOn: day,
  endsAt: time,
  fromPlace: words(120),
  toPlace: words(120),
  distance: amount(99_999, 1),
  people: amount(999),
  wind: amount(12),
  windFrom: oneOf(["", ...windDirections]),
  sea: amount(9),
  fuel: amount(999_999, 1),
  water: amount(999_999, 1),
  drill: oneOf(["", ...drillKinds]),
  takingPart: links(100),
  engineHours,
  details: words(4000),
};

/** The entries of one month (YYYY-MM), the latest day first. */
export async function loadLogMonth(
  member: YachtMember,
  month: string,
): Promise<LogEntry[]> {
  const { service, yacht } = member;
  const { data, error } = await service
    .from("yacht_log_entries")
    .select("*")
    .eq("yacht_id", yacht.id)
    .gte("day", `${month}-01`)
    .lt("day", nextMonth(month))
    .order("day", { ascending: false })
    .order("starts_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  const rows = (data || []) as Row[];
  const [names, photos] = await Promise.all([
    loadNames(
      service,
      rows.flatMap((row) => [row.created_by, row.changed_by]),
      rows.flatMap((row) => row.taking_part as string[]),
    ),
    loadRecordPhotos(
      member,
      "log",
      rows.map((row) => text(row.id)),
    ),
  ]);
  return rows.map((row) => ({
    id: text(row.id),
    kind: row.kind as LogKind,
    day: text(row.day),
    startsAt: text(row.starts_at).slice(0, 5) || null,
    endsOn: text(row.ends_on) || null,
    endsAt: text(row.ends_at).slice(0, 5) || null,
    fromPlace: text(row.from_place),
    toPlace: text(row.to_place),
    distance: number(row.distance),
    people: number(row.people),
    wind: number(row.wind),
    windFrom: text(row.wind_from),
    sea: number(row.sea),
    fuel: number(row.fuel),
    water: number(row.water),
    drill: text(row.drill) as DrillKind | "",
    takingPart: (row.taking_part as string[]).map((id) => ({
      id,
      name: names.profiles.get(id) || "",
    })),
    engineHours: row.engine_hours as EngineHours[],
    details: text(row.details),
    photos: photos.get(text(row.id)) || [],
    ...writerOf(row, names, member, false),
  }));
}

/** Where the logbook begins, the hour meters, and the last drills. */
export async function loadLogSurroundings({ service, yacht }: YachtMember) {
  const [first, machines, ...drills] = await Promise.all([
    service
      .from("yacht_log_entries")
      .select("day")
      .eq("yacht_id", yacht.id)
      .order("day", { ascending: true })
      .limit(1)
      .maybeSingle(),
    service
      .from("yacht_equipment")
      .select("id,name,hours")
      .eq("yacht_id", yacht.id)
      .not("hours", "is", null)
      .order("name")
      .limit(30),
    ...monthlyDrills.map((drill) =>
      service
        .from("yacht_log_entries")
        .select("day")
        .eq("yacht_id", yacht.id)
        .eq("kind", "drill")
        .eq("drill", drill)
        .order("day", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ),
  ]);
  for (const { error } of [first, machines, ...drills]) if (error) throw error;
  return {
    firstMonth: first.data ? text(first.data.day).slice(0, 7) : null,
    machines: ((machines.data || []) as Row[]).map((row) => ({
      id: text(row.id),
      name: text(row.name),
      hours: number(row.hours) || 0,
    })),
    lastDrills: Object.fromEntries(
      monthlyDrills.flatMap((drill, index) => {
        const { data } = drills[index];
        return data ? [[drill, text(data.day)]] : [];
      }),
    ),
  };
}

export async function countLogMonth(
  { service, yacht }: YachtMember,
  month: string,
) {
  const { data, error } = await service
    .from("yacht_log_entries")
    .select("kind,distance")
    .eq("yacht_id", yacht.id)
    .gte("day", `${month}-01`)
    .lt("day", nextMonth(month))
    .limit(1000);
  if (error) throw error;
  const rows = (data || []) as Row[];
  return {
    entries: rows.length,
    distance: rows.reduce((all, row) => all + (number(row.distance) || 0), 0),
  };
}

/** The month a page asks for, or the one of today. */
export function askedMonth(request: Request) {
  const month = new URL(request.url).searchParams.get("month") || "";
  return /^20\d\d-(0[1-9]|1[0-2])$/.test(month)
    ? month
    : new Date().toISOString().slice(0, 7);
}

/** The first day of the month after this one. */
export function nextMonth(month: string) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 10);
}
