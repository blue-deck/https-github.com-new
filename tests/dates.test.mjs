import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const { formatDay, formatMoment, formatMonth, formatShortDay } =
  loadModule("app/lib/dates.ts");
const now = new Date(2026, 11, 27, 12);

test("days read naturally in both languages and never move to another day", () => {
  assert.equal(formatDay("2027-03-01", "tr"), "1 Mar 2027");
  assert.equal(formatDay("2027-08-01", "tr"), "1 Ağu 2027");
  assert.equal(formatDay("2027-08-01", "en"), "1 Aug 2027");
  assert.equal(formatDay("2027-08-01T23:59:00Z", "en"), "1 Aug 2027");
});

test("a month is written out", () => {
  assert.equal(formatMonth("2026-12", "tr"), "Aralık 2026");
  assert.equal(formatMonth("2026-12-31T23:00:00Z", "en"), "December 2026");
  for (const value of ["", "soon"]) assert.equal(formatMonth(value, "tr"), "");
});

test("narrow places leave out the current year only", () => {
  assert.equal(formatShortDay("2026-12-31", "tr", now), "31 Ara");
  assert.equal(formatShortDay("2027-01-01", "tr", now), "1 Oca 2027");
});

test("moments of today are named as such", () => {
  const morning = new Date(2026, 11, 27, 8, 5).toISOString();
  assert.equal(formatMoment(morning, "tr", now), "Bugün 08:05");
  assert.equal(formatMoment(morning, "en", now), "Today 08:05");
  const autumn = new Date(2026, 9, 3, 18, 40).toISOString();
  assert.equal(formatMoment(autumn, "en", now), "3 Oct, 18:40");
});

test("a missing or broken date shows nothing", () => {
  for (const format of [formatDay, formatShortDay, formatMoment]) {
    for (const value of [null, undefined, "", "soon"]) {
      assert.equal(format(value, "tr"), "");
    }
  }
});
