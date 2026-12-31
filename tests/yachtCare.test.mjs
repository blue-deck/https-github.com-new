import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const care = loadModule("app/lib/yachtCare.ts");
const texts = loadModule("app/lib/careTexts.ts");
const numbers = loadModule("app/lib/numbers.ts");
const { serviceState, sortServices, dayAfter, hoursLeft } = care;

test("a number means the same whoever types it", () => {
  const { numberFrom, numberText, formatNumber } = numbers;
  for (const [typed, tr, en] of [
    ["1240", 1240, 1240],
    ["1240,5", 1240.5, 1240.5],
    ["1240.5", 1240.5, 1240.5],
    ["1.240,5", 1240.5, 1240.5],
    ["1,240.5", 1240.5, 1240.5],
    // Only the language says what this one is.
    ["1.240", 1240, 1.24],
    ["1,240", 1.24, 1240],
    ["1.240.000", 1240000, 1240000],
    [" 1 240 ", 1240, 1240],
    ["", null, null],
    ["-5", undefined, undefined],
    ["12 saat", undefined, undefined],
  ]) {
    assert.equal(numberFrom(typed, "tr"), tr, `${typed} in Turkish`);
    assert.equal(numberFrom(typed, "en"), en, `${typed} in English`);
  }
  // What stands in a field is read back as it was.
  for (const language of ["en", "tr"]) {
    for (const value of [0, 0.5, 1240.5, 99999]) {
      assert.equal(numberFrom(numberText(value, language), language), value);
    }
  }
  assert.equal(formatNumber(1240.5, "tr"), "1.240,5");
  assert.equal(formatNumber(1240.5, "en"), "1,240.5");
});

test("a service stands as the database says it does", () => {
  // The same cases as in supabase/tests/yacht_care_smoke.sql.
  const cases = [
    ["2026-12-31", null, null, null, "late"],
    ["2027-01-01", null, null, null, "soon"],
    ["2027-01-31", null, null, null, "soon"],
    ["2027-02-01", null, null, null, "later"],
    [null, 1250, 1250, 250, "late"],
    [null, 1250, 1225, 250, "soon"],
    [null, 1250, 1224, 250, "later"],
    ["2027-08-01", 1250, 1300, 250, "late"],
    [null, null, 1200, 250, "unknown"],
    [null, 1250, null, 250, "unknown"],
  ];
  for (const [nextDueOn, nextDueHours, hours, everyHours, state] of cases) {
    assert.equal(
      serviceState(
        { nextDueOn, nextDueHours, everyHours },
        hours,
        "2027-01-01",
      ),
      state,
      JSON.stringify([nextDueOn, nextDueHours, hours]),
    );
  }
  assert.equal(hoursLeft({ nextDueHours: 1250 }, 1240.3), 9.7);
  assert.equal(dayAfter("2026-12-31", 1), "2027-01-01");
  assert.equal(dayAfter("2024-03-01", -1), "2024-02-29");
});

const service = (title, change) => ({
  title,
  equipmentId: "E1",
  everyMonths: 12,
  everyHours: 250,
  nextDueOn: null,
  nextDueHours: null,
  ...change,
});

test("what has to be done first stands first", () => {
  const sorted = sortServices(
    [
      service("later", { nextDueOn: "2027-12-01" }),
      service("without a date"),
      service("in ten hours", { nextDueHours: 1250 }),
      service("in January", { nextDueOn: "2027-01-20" }),
      service("late by hours", { nextDueHours: 1200 }),
      service("late by day", { nextDueOn: "2026-12-01" }),
    ],
    () => 1240,
    "2027-01-01",
  );
  assert.deepEqual(
    sorted.map(({ service: { title }, state }) => [title, state]),
    [
      ["late by day", "late"],
      ["late by hours", "late"],
      ["in January", "soon"],
      ["in ten hours", "soon"],
      ["without a date", "unknown"],
      ["later", "later"],
    ],
  );
});

test("when a service is due is said in the few words of a mark", (t) => {
  const today = "2027-01-01";
  t.mock.timers.enable({ apis: ["Date"], now: new Date(`${today}T09:00`) });
  const said = (change, hours, language = "en") => {
    const entry = service("Oil", change);
    const state = serviceState(entry, hours, today);
    return texts.dueText(entry, hours, state, language, today);
  };
  assert.equal(said({ nextDueOn: "2026-12-20" }, null), "Late · 20 Dec 2026");
  assert.equal(said({ nextDueHours: 1200 }, 1206, "tr"), "6 saat geçti");
  assert.equal(said({ nextDueHours: 1200 }, 1200, "tr"), "Saati geldi");
  assert.equal(said({ nextDueHours: 1250 }, 1240.5), "9.5 hours left");
  assert.equal(said({}, 1240, "tr"), "Son tarihi girin");
  // With both the one that comes first is said.
  const both = { nextDueOn: "2027-12-01", nextDueHours: 1250 };
  assert.equal(said(both, 1240, "tr"), "10 saat kaldı");
  assert.match(said(both, 1010), /1 Dec/);
});

test("how often something is done reads like a sentence", () => {
  const said = (everyMonths, everyHours, language) =>
    texts.intervalText({ everyMonths, everyHours }, language);
  assert.equal(said(12, 250, "tr"), "250 saatte ya da yılda bir");
  assert.equal(said(1, null, "tr"), "ayda bir");
  assert.equal(said(6, null, "tr"), "6 ayda bir");
  assert.equal(said(null, 1000, "tr"), "1.000 saatte bir");
  assert.equal(said(12, 250, "en"), "every 250 hours or year");
  assert.equal(said(1, null, "en"), "every month");
  assert.equal(said(null, 1000, "en"), "every 1,000 hours");
});

test("ready-made services have both names, and a sensible rhythm", () => {
  assert.deepEqual(
    Object.keys(texts.readyServices).sort(),
    [...care.equipmentKinds].sort(),
  );
  assert.deepEqual(
    Object.keys(texts.equipmentKindLabels).sort(),
    [...care.equipmentKinds].sort(),
  );
  const names = new Map();
  for (const [kind, ready] of Object.entries(texts.readyServices)) {
    // More would not fit into the ids the window prepares.
    assert.ok(ready.length <= 12, kind);
    for (const { en, tr, months, hours } of ready) {
      assert.ok(en && tr, kind);
      assert.ok(months || hours, en);
      assert.equal(names.get(en) ?? tr, tr, `${en} has two Turkish names`);
      names.set(en, tr);
      assert.equal(texts.serviceLabel(en, "tr"), tr);
      assert.equal(
        texts.serviceTitleFrom(` ${tr.toLocaleUpperCase("tr")} `),
        en,
      );
    }
  }
  assert.equal(texts.serviceTitleFrom(" Zil ayarı "), "Zil ayarı");
  assert.equal(texts.serviceLabel("Zil ayarı", "en"), "Zil ayarı");
});
