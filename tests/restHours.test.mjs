import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const {
  brokenRestRules,
  clockOf,
  daysOfMonth,
  restOf,
  restOfWeek,
  restStanding,
  workOf,
  workPeriods,
} = loadModule("app/lib/restHours.ts");
const { dayAfter } = loadModule("app/lib/yachtCare.ts");

/** A day of work from and to these hours: work(8, 12, 13, 17). */
const work = (...hours) =>
  workOf(
    Array.from({ length: hours.length / 2 }, (_, index) => ({
      from: hours[index * 2] * 2,
      to: hours[index * 2 + 1] * 2,
    })),
  );
const first = "2026-12-07";
/** The rules that are broken when these days follow each other. */
const broken = (...days) => {
  const known = new Map(days.map((marks, n) => [dayAfter(first, n), marks]));
  const last = dayAfter(first, days.length - 1);
  return [...brokenRestRules(known, first, last)].map(([day, rules]) => [
    (Date.parse(day) - Date.parse(first)) / 86_400_000,
    ...rules,
  ]);
};

test("a day of work is kept half hour by half hour", () => {
  const day = work(8, 12, 13.5, 17);
  assert.equal(day.length, 48);
  assert.deepEqual(workPeriods(day), [
    { from: 16, to: 24 },
    { from: 27, to: 34 },
  ]);
  assert.equal(workOf(workPeriods(day)), day);
  assert.equal(restOf(day), 16.5);
  assert.deepEqual([17, 0, 48].map(clockOf), ["08:30", "00:00", "24:00"]);
  // Periods that overlap are worked once.
  assert.equal(restOf(work(8, 12, 10, 14)), 18);
});

test("a usual day breaks no rule", () => {
  assert.deepEqual(broken(work(8, 12, 13, 17), work(8, 12, 13, 17)), []);
  // Fourteen hours of work with ten hours of rest after them are allowed.
  assert.deepEqual(broken(work(8, 22), work(8, 12)), []);
  assert.deepEqual(broken(work()), []);
});

test("less than ten hours within twenty-four are too few", () => {
  assert.deepEqual(broken(work(6, 12, 13, 22), work(6, 10)), [[0, "day"]]);
  // It does not matter on which day the rest falls.
  assert.deepEqual(broken(work(20, 24), work(0, 4, 9, 19)), [
    [0, "day", "long"],
  ]);
});

test("one rest has six hours without a break, and only two count", () => {
  // Twelve hours of rest, but never more than four at once.
  assert.deepEqual(
    broken(work(0, 4, 8, 12, 16, 20), work(0, 4, 8, 12, 16, 20)).map(
      ([day, ...rules]) => [day, rules.includes("long"), rules.includes("day")],
    ),
    [
      [0, true, true],
      [1, true, true],
    ],
  );
  // Three rests of 6, 3 and 3 hours: only the two longest count.
  assert.deepEqual(broken(work(8, 13, 16, 20, 23, 24), work(0, 2, 8, 12)), [
    [0, "day"],
  ]);
});

test("a break of half an hour is no rest", () => {
  assert.deepEqual(broken(work(6, 13, 13.5, 21), work(12, 14)), [
    [0, "day", "stretch"],
  ]);
  // An hour is one: with the nine of the night there are just enough.
  assert.deepEqual(broken(work(6, 13, 14, 21), work(12, 14)), []);
});

test("a week has seventy-seven hours of rest", () => {
  // Fourteen hours a day: every single day is allowed, seven are not.
  const long = work(6, 20);
  const week = broken(...Array.from({ length: 9 }, () => long));
  assert.deepEqual(week.slice(0, 2), [
    [0, "week"],
    [1, "week"],
  ]);
  // The last days are not over: what is not written down counts as rest.
  assert.ok(week.length < 9);
});

test("what is not written down is never held against anybody", () => {
  const known = new Map([[first, work(8, 22)]]);
  assert.equal(brokenRestRules(known, first, first).size, 0);
  assert.equal(restOfWeek(known, first), null);
  const week = new Map(
    Array.from({ length: 7 }, (_, n) => [dayAfter(first, n), work(8, 18)]),
  );
  assert.equal(restOfWeek(week, dayAfter(first, 6)), 98);
});

test("a month counts the days that have come", () => {
  assert.equal(daysOfMonth("2026-02").length, 28);
  assert.equal(daysOfMonth("2028-02").at(-1), "2028-02-29");
  const entry = (day, marks) => ({ day, work: marks, note: "", changedBy: "" });
  const { days, written, missing, broken } = restStanding(
    [
      entry("2026-12-01", work(8, 12)),
      entry("2026-12-02", work(4, 12, 13, 23)),
      // The week before is only there for the rules.
      entry("2026-11-30", work(8, 12)),
    ],
    "2026-12",
    "2026-12-04",
  );
  assert.equal(days.length, 4);
  assert.deepEqual([written, missing, broken.size], [2, 1, 1]);
  assert.equal(restStanding([], "2027-01", "2026-12-04").days.length, 0);
});
