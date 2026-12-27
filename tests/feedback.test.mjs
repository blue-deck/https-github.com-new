import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  confirmAction,
  dismissNotice,
  getFeedbackState,
  notify,
  settleConfirmation,
} from "../app/lib/feedback.ts";

test("notices do not stack copies and only the newest three stay", () => {
  notify.error("Could not save.");
  notify.error("Could not save.");
  assert.equal(getFeedbackState().notices.length, 1);

  notify.success("Saved.");
  notify.info("One");
  notify.info("Two");
  assert.deepEqual(
    getFeedbackState().notices.map((notice) => notice.message),
    ["Saved.", "One", "Two"],
  );

  dismissNotice(getFeedbackState().notices[0].id);
  assert.equal(getFeedbackState().notices.length, 2);
  notify.info("   ");
  assert.equal(getFeedbackState().notices.length, 2);
});

test("a question resolves with the answer, and a newer question cancels the old one", async () => {
  const question = { title: "Remove?", message: "Sure?", confirmLabel: "Remove" };
  const first = confirmAction(question);
  const second = confirmAction(question);
  assert.equal(await first, false);
  assert.equal(getFeedbackState().confirmation.title, "Remove?");
  settleConfirmation(true);
  assert.equal(await second, true);
  assert.equal(getFeedbackState().confirmation, null);
});

test("no page falls back to the browser's own alert and confirm boxes", () => {
  const app = new URL("../app/", import.meta.url);
  const offenders = readdirSync(app, { recursive: true })
    .filter((file) => /\.tsx?$/.test(file))
    .filter((file) =>
      /(?<![\w.])(?:window\.)?(?:alert|confirm|prompt)\(/.test(
        readFileSync(new URL(file, app), "utf8").replace(/\/\/.*$/gm, ""),
      ),
    );
  assert.deepEqual(offenders, []);
});
