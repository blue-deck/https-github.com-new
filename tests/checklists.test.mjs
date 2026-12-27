import assert from "node:assert/strict";
import test from "node:test";
import {
  canChangeProof,
  checklistDueState,
  checklistFrequency,
  checklistProgress,
  firstDueDay,
  isCalendarDay,
  sortChecklists,
} from "../app/lib/checklists.ts";

const today = "2026-12-27";
const list = (id, values = {}) => ({
  id,
  completed: false,
  completedAt: null,
  createdAt: "2026-12-01T08:00:00Z",
  dueDate: null,
  ...values,
});

test("a checklist is late only after its day has passed", () => {
  const state = (dueDate, completed = false) =>
    checklistDueState({ dueDate, completed }, today);
  assert.equal(state("2026-12-26"), "late");
  assert.equal(state("2026-12-27"), "today");
  assert.equal(state("2026-12-29"), "soon");
  assert.equal(state("2026-12-30"), "later");
  assert.equal(state(null), "none");
  assert.equal(state("2026-02-31"), "none");
  assert.equal(
    state("2026-12-01", true),
    "none",
    "finished work is never late",
  );
});

test("what needs attention comes first and finished work last", () => {
  assert.deepEqual(
    sortChecklists(
      [
        list("done long ago", {
          completed: true,
          completedAt: "2026-11-01T08:00:00Z",
        }),
        list("no date"),
        list("later", { dueDate: "2027-02-01" }),
        list("done yesterday", {
          completed: true,
          completedAt: "2026-12-26T08:00:00Z",
        }),
        list("today", { dueDate: "2026-12-27" }),
        list("late", { dueDate: "2026-12-20" }),
        list("very late", { dueDate: "2026-12-10" }),
      ],
      today,
    ).map((entry) => entry.id),
    [
      "very late",
      "late",
      "today",
      "later",
      "no date",
      "done yesterday",
      "done long ago",
    ],
  );
});

test("the first repeating checklist is due when its period ends", () => {
  const sunday = new Date(2026, 11, 27, 9);
  const monday = new Date(2026, 11, 28, 9);
  assert.equal(firstDueDay("daily", sunday), "2026-12-27");
  assert.equal(firstDueDay("weekly", sunday), "2026-12-27");
  assert.equal(firstDueDay("weekly", monday), "2027-01-03");
  assert.equal(firstDueDay("monthly", monday), "2026-12-31");
  assert.equal(firstDueDay("monthly", new Date(2028, 1, 1, 9)), "2028-02-29");
});

test("a proof photo can be corrected for one day after completion", () => {
  const now = Date.parse("2026-12-27T12:00:00Z");
  assert.equal(
    canChangeProof({ completed: false, completedAt: null }, now),
    true,
  );
  assert.equal(
    canChangeProof(
      { completed: true, completedAt: "2026-12-26T12:01:00Z" },
      now,
    ),
    true,
  );
  assert.equal(
    canChangeProof(
      { completed: true, completedAt: "2026-12-26T12:00:00Z" },
      now,
    ),
    false,
  );
  assert.equal(
    canChangeProof({ completed: true, completedAt: null }, now),
    false,
  );
});

test("a repeat period is recognised in any spelling and never guessed", () => {
  assert.equal(checklistFrequency(" Weekly "), "weekly");
  assert.equal(checklistFrequency("Haftalık"), "one-time");
  assert.equal(checklistFrequency(null), "one-time");
});

test("progress and calendar days", () => {
  const tasks = [
    { completed: true },
    { completed: false },
    { completed: false },
  ];
  assert.deepEqual(checklistProgress({ tasks }), {
    total: 3,
    done: 1,
    percent: 33,
  });
  assert.deepEqual(checklistProgress({ tasks: [] }), {
    total: 0,
    done: 0,
    percent: 0,
  });
  assert.equal(isCalendarDay("2028-02-29"), true);
  for (const value of ["2027-02-29", "27/12/2026", "2026-12-27T00:00:00Z", 5]) {
    assert.equal(isCalendarDay(value), false, String(value));
  }
});
