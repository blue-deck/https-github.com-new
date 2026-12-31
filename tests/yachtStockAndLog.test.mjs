import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const stock = loadModule("app/lib/yachtStock.ts");
const stockTexts = loadModule("app/lib/stockTexts.ts");
const log = loadModule("app/lib/yachtLog.ts");
const logTexts = loadModule("app/lib/logTexts.ts");
const expenses = loadModule("app/lib/yachtExpenses.ts");
const expenseTexts = loadModule("app/lib/expenseTexts.ts");

const alike = (labels, names) =>
  assert.deepEqual(Object.keys(labels).sort(), [...names].sort());

test("everything somebody can choose has a name in both languages", () => {
  alike(stockTexts.categoryLabels, stock.itemCategories);
  alike(logTexts.logKindLabels, log.logKinds);
  alike(logTexts.drillLabels, log.drillKinds);
  alike(expenseTexts.expenseCategoryLabels, expenses.expenseCategories);
  alike(expenseTexts.paymentLabels, expenses.paymentWays);
  for (const language of ["en", "tr"]) {
    assert.equal(logTexts.windNames[language].length, 13);
    assert.equal(logTexts.seaNames[language].length, 10);
    for (const direction of log.windDirections) {
      assert.ok(logTexts.directionLabel(direction, language), direction);
    }
    for (const unit of stock.itemUnits) {
      assert.ok(stockTexts.unitLabel(unit, language), unit);
    }
  }
});

test("what is below its minimum has to be bought, and what somebody wants", () => {
  const missing = (quantity, minimum, toBuy = 0) =>
    stock.missingAmount({ quantity, minimum, toBuy });
  assert.equal(missing(1, 4), 3);
  assert.equal(missing(4, 4), 0);
  assert.equal(missing(0, null), 0);
  assert.equal(missing(10, 4, 6), 6);
  assert.equal(missing(1, 4, 6), 6);
  assert.equal(missing(0.1, 0.4), 0.3);
});

test("amounts read the way people say them", () => {
  const { quantityText, changeText } = stockTexts;
  assert.equal(quantityText(1, "bottle", "en"), "1 bottle");
  assert.equal(quantityText(2.5, "litre", "en"), "2.5 litres");
  assert.equal(quantityText(2.5, "litre", "tr"), "2,5 litre");
  const change = { kind: "used", amount: 2, by: "Elif" };
  assert.equal(changeText(change, "piece", "tr"), "Elif 2 adet aldı");
  assert.equal(
    changeText({ ...change, kind: "counted", by: "" }, "piece", "en"),
    "A former member counted 2 pieces",
  );
});

const entry = (change) => ({
  kind: "voyage",
  day: "2026-12-22",
  startsAt: null,
  endsOn: null,
  endsAt: null,
  fromPlace: "",
  toPlace: "",
  distance: null,
  fuel: null,
  water: null,
  wind: null,
  windFrom: "",
  sea: null,
  drill: "",
  details: "",
  ...change,
});

test("a voyage lasts from casting off to arriving, also over midnight", () => {
  const minutes = (startsAt, endsAt, endsOn = null) =>
    log.minutesUnderway(entry({ startsAt, endsAt, endsOn }));
  assert.equal(minutes("08:30", "14:10"), 340);
  assert.equal(minutes("20:00", "06:30", "2026-12-23"), 630);
  assert.equal(minutes("20:00", "06:30"), null);
  assert.equal(minutes("08:30", null), null);
  assert.equal(logTexts.durationText(340, "tr"), "5 sa 40 dk");
  assert.equal(logTexts.durationText(120, "en"), "2 h");
  assert.equal(logTexts.durationText(0, "en"), "0 min");
});

test("a month of the logbook adds up", () => {
  const totals = log.logTotals([
    entry({ distance: 42.5, startsAt: "08:00", endsAt: "14:00" }),
    entry({ distance: 68.1 }),
    entry({ kind: "fuel", fuel: 1200, water: 800 }),
    entry({ kind: "note", distance: 5 }),
  ]);
  assert.deepEqual(totals, {
    voyages: 2,
    distance: 110.6,
    minutes: 360,
    fuel: 1200,
    water: 800,
  });
});

test("every kind of entry has a title and its weather in words", () => {
  const title = (change, language = "tr") =>
    logTexts.logTitle(entry(change), language);
  assert.equal(
    title({ fromPlace: "Göcek", toPlace: "Marmaris" }),
    "Göcek → Marmaris",
  );
  assert.equal(title({ fromPlace: "Göcek" }), "Göcek");
  assert.equal(
    title({ kind: "fuel", fuel: 1200, water: 800 }),
    "1.200 L yakıt, 800 L su",
  );
  assert.equal(title({ kind: "drill", drill: "fire" }), "Yangın tatbikatı");
  assert.equal(title({ kind: "note", details: "Bir\nİki" }), "Bir");
  assert.equal(
    logTexts.weatherText(entry({ wind: 4, windFrom: "NW", sea: 3 }), "en"),
    "Moderate breeze (4 Bft), from the north-west, sea: slight",
  );
  assert.equal(logTexts.weatherText(entry(), "tr"), "");
});

test("money of different countries is never added up", () => {
  const spent = (amount, currency) => ({ amount, currency });
  assert.deepEqual(
    expenses.totalsByCurrency([
      spent(0.1, "EUR"),
      spent(0.2, "EUR"),
      spent(2450.75, "TRY"),
    ]),
    [
      { currency: "TRY", amount: 2450.75 },
      { currency: "EUR", amount: 0.3 },
    ],
  );
  assert.deepEqual(expenses.totalsByCurrency([]), []);
});
