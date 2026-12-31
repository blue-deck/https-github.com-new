import { dayAfter } from "./yachtCare";
import type { YachtPlaceOf } from "./yachtRecords";

/**
 * Hours of work and rest. A day is a line of 48 marks, one for every half hour
 * from midnight: 1 is work, 0 is rest. Nothing is known about a day without
 * such a line.
 *
 * The rules are those of the Maritime Labour Convention and of STCW: at least
 * 10 hours of rest in any 24 hours, in no more than two periods of which one
 * has 6 hours; no more than 14 hours between two of them; and at least 77
 * hours in any 7 days. The 24 hours and the 7 days are counted from the start
 * of every period of work.
 */

export const halfHours = 48;
const week = 7 * halfHours;
/** A break of less than an hour is no rest. */
const shortestRest = 2;

export const restRules = ["day", "long", "stretch", "week"] as const;
export type RestRule = (typeof restRules)[number];

/** From one half hour to another; 48 is midnight at the end of the day. */
export type WorkPeriod = { from: number; to: number };

export type RestDay = {
  day: string;
  work: string;
  note: string;
  /** Set when somebody else than the person wrote it. */
  changedBy: string;
};

/** Who agreed to a month, and when. */
export type RestAgreement = {
  confirmedAt: string | null;
  approvedAt: string | null;
  approvedBy: string;
};

export type RestPerson = {
  profileId: string;
  name: string;
  position: string;
  /** False for somebody who has left the yacht. */
  onBoard: boolean;
};

/** One person's month, with the days around it that the rules look at. */
export type RestMonth = RestPerson & {
  days: RestDay[];
  agreement: RestAgreement | null;
};

export type YachtRest = YachtPlaceOf & {
  /** YYYY-MM */
  month: string;
  /** For the crew only the own one. */
  people: RestMonth[];
};

export const dayOff = "0".repeat(halfHours);

export function workPeriods(work: string): WorkPeriod[] {
  return [...work.matchAll(/1+/g)].map(({ index, 0: marks }) => ({
    from: index,
    to: index + marks.length,
  }));
}

export function workOf(periods: readonly WorkPeriod[]) {
  const marks = [...dayOff];
  for (const { from, to } of periods) marks.fill("1", from, to);
  return marks.join("");
}

/** Hours of rest on one day. */
export const restOf = (work: string) =>
  (halfHours - work.replaceAll("0", "").length) / 2;

/** 17 is 08:30; 48 is 24:00. */
export function clockOf(halfHour: number) {
  const hours = String(Math.floor(halfHour / 2)).padStart(2, "0");
  return `${hours}:${halfHour % 2 ? "30" : "00"}`;
}

/**
 * Which rules are broken, by the day on which the period of work began. What
 * is not written down yet counts as rest: it is never held against anybody.
 */
export function brokenRestRules(
  days: ReadonlyMap<string, string>,
  from: string,
  to: string,
): Map<string, RestRule[]> {
  const start = dayAfter(from, -1);
  let marks = "";
  for (let day = start; day <= dayAfter(to, 7); day = dayAfter(day, 1)) {
    marks += days.get(day) || dayOff;
  }
  const broken = new Map<string, RestRule[]>();
  let at = 0;
  for (let day = from; day <= to; day = dayAfter(day, 1)) {
    at += halfHours;
    const rules = new Set<RestRule>();
    for (let begin = at; begin < at + halfHours; begin += 1) {
      if (marks[begin] !== "1" || marks[begin - 1] === "1") continue;
      const [longest = 0, second = 0] = restPeriods(
        marks.slice(begin, begin + halfHours),
      ).sort((one, other) => other - one);
      if (longest < 12) rules.add("long");
      if (longest + second < 20) rules.add("day");
      if (stretchFrom(marks, begin) > 28) rules.add("stretch");
      const rest = marks.slice(begin, begin + week).replaceAll("1", "");
      if (rest.length < 77 * 2) rules.add("week");
    }
    if (rules.size) {
      broken.set(
        day,
        restRules.filter((rule) => rules.has(rule)),
      );
    }
  }
  return broken;
}

/** The lengths of all breaks that count as rest. */
function restPeriods(marks: string) {
  return [...marks.matchAll(/0+/g)]
    .map(([rest]) => rest.length)
    .filter((length) => length >= shortestRest);
}

/** How long somebody is up until the next break that counts as rest. */
function stretchFrom(marks: string, begin: number) {
  const next = marks.indexOf("0".repeat(shortestRest), begin);
  return (next < 0 ? marks.length : next) - begin;
}

/** Rest in the seven days that end on this one, or null with a gap. */
export function restOfWeek(days: ReadonlyMap<string, string>, day: string) {
  let rest = 0;
  for (let back = 0; back < 7; back += 1) {
    const work = days.get(dayAfter(day, -back));
    if (!work) return null;
    rest += restOf(work);
  }
  return rest;
}

/** Every day of a month (YYYY-MM). */
export function daysOfMonth(month: string) {
  const days: string[] = [];
  for (let day = `${month}-01`; day.startsWith(month); day = dayAfter(day, 1)) {
    days.push(day);
  }
  return days;
}

/** How a month of somebody stands. Only days that have come count. */
export function restStanding(
  entries: readonly RestDay[],
  month: string,
  today: string,
) {
  const known = new Map(entries.map(({ day, work }) => [day, work]));
  const days = daysOfMonth(month).filter((day) => day <= today);
  return {
    known,
    days,
    broken: days.length
      ? brokenRestRules(known, days[0], days[days.length - 1])
      : new Map<string, RestRule[]>(),
    written: days.filter((day) => known.has(day)).length,
    // Today is not over yet.
    missing: days.filter((day) => day < today && !known.has(day)).length,
  };
}
