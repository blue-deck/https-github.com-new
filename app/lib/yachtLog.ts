import type {
  RecordPhoto,
  RecordWriter,
  YachtPerson,
  YachtPlaceOf,
} from "./yachtRecords";

/** The logbook: voyages, what was taken on board, drills, incidents, notes. */

export const logKinds = [
  "voyage",
  "fuel",
  "drill",
  "incident",
  "note",
] as const;
export type LogKind = (typeof logKinds)[number];

export const windDirections = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
] as const;

export const drillKinds = [
  "fire",
  "abandon_ship",
  "man_overboard",
  "first_aid",
  "steering",
  "pollution",
  "security",
  "other",
] as const;
export type DrillKind = (typeof drillKinds)[number];

/** Drills everybody on board should take part in once a month. */
export const monthlyDrills: readonly DrillKind[] = ["fire", "abandon_ship"];

export type EngineHours = { id: string; name: string; hours: number };

export type LogEntry = RecordWriter & {
  id: string;
  kind: LogKind;
  /** Days and times as the clock on board shows them. */
  day: string;
  startsAt: string | null;
  endsOn: string | null;
  endsAt: string | null;
  fromPlace: string;
  toPlace: string;
  /** Nautical miles. */
  distance: number | null;
  people: number | null;
  /** Beaufort, where it comes from, and the Douglas sea scale. */
  wind: number | null;
  windFrom: string;
  sea: number | null;
  /** Litres taken on board. */
  fuel: number | null;
  water: number | null;
  drill: DrillKind | "";
  takingPart: Array<{ id: string; name: string }>;
  engineHours: EngineHours[];
  details: string;
  photos: RecordPhoto[];
};

export type YachtLog = YachtPlaceOf & {
  people: YachtPerson[];
  /** YYYY-MM */
  month: string;
  /** The month of the first entry, or none while the logbook is empty. */
  firstMonth: string | null;
  entries: LogEntry[];
  /** Machines with an hour meter. */
  machines: EngineHours[];
  /** When each monthly drill was held last. */
  lastDrills: Partial<Record<DrillKind, string>>;
};

/** Minutes from casting off to arriving, or null while one is not known. */
export function minutesUnderway({
  day,
  startsAt,
  endsOn,
  endsAt,
}: Pick<LogEntry, "day" | "startsAt" | "endsOn" | "endsAt">) {
  if (!startsAt || !endsAt) return null;
  const minutes =
    (Date.parse(`${endsOn || day}T${endsAt}:00Z`) -
      Date.parse(`${day}T${startsAt}:00Z`)) /
    60_000;
  return minutes >= 0 ? minutes : null;
}

export function logTotals(entries: readonly LogEntry[]) {
  const sum = (values: Array<number | null>) =>
    Math.round(values.reduce<number>((all, one) => all + (one || 0), 0) * 10) /
    10;
  const voyages = entries.filter(({ kind }) => kind === "voyage");
  return {
    voyages: voyages.length,
    distance: sum(voyages.map(({ distance }) => distance)),
    minutes: sum(voyages.map(minutesUnderway)),
    fuel: sum(entries.map(({ fuel }) => fuel)),
    water: sum(entries.map(({ water }) => water)),
  };
}
