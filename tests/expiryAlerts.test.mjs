import assert from "node:assert/strict";
import test from "node:test";
import {
  daysUntilExpiry,
  expiryState,
  sortByExpiry,
  worstExpiryState,
} from "../app/lib/expiryAlerts.ts";

const now = new Date(2026, 11, 27, 12);

test("a paper stands out in the three months before it runs out", () => {
  assert.equal(expiryState("2027-03-27", now), "soon");
  assert.equal(expiryState("2027-03-28", now), "none");
  assert.equal(expiryState("2026-12-27", now), "soon", "valid until tonight");
  assert.equal(expiryState("2026-12-26", now), "expired");
});

test("a paper without a real date never raises a reminder", () => {
  for (const date of [null, undefined, "", "27/12/2026", "2027-02-30"]) {
    assert.equal(expiryState(date, now), "none", String(date));
    assert.equal(daysUntilExpiry(date, now), null, String(date));
  }
});

test("days are counted by the calendar, whatever the time of day", () => {
  assert.equal(daysUntilExpiry("2026-12-28", new Date(2026, 11, 27, 0, 1)), 1);
  assert.equal(daysUntilExpiry("2026-12-28", new Date(2026, 11, 27, 23, 59)), 1);
});

test("one expired paper is what counts for a person", () => {
  const papers = (...dates) => dates.map((expiryDate) => ({ expiryDate }));
  assert.equal(worstExpiryState(papers("2027-01-05", "2026-12-26"), now), "expired");
  assert.equal(worstExpiryState(papers("2030-01-05", "2027-01-05"), now), "soon");
  assert.equal(worstExpiryState(papers("2030-01-05", null), now), "none");
  assert.equal(worstExpiryState([], now), "none");
});

test("what runs out first comes first and the rest keeps its order", () => {
  const paper = (id, expiryDate) => ({ id, expiryDate });
  assert.deepEqual(
    sortByExpiry(
      [
        paper("new", null),
        paper("later", "2027-02-25"),
        paper("far away", "2028-01-01"),
        paper("expired", "2026-12-22"),
        paper("soon", "2027-01-05"),
      ],
      now,
    ).map((entry) => entry.id),
    ["expired", "soon", "later", "new", "far away"],
  );
});
