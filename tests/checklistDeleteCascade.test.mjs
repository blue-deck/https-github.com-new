import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sql = readFileSync(
  new URL("../supabase/migrations/20261217133500_allow_open_checklist_delete.sql", import.meta.url),
  "utf8",
);
const body = (name) => {
  const start = sql.indexOf("$function$", sql.indexOf(`function private.${name}(`)) + 10;
  return sql.slice(start, sql.indexOf("$function$", start));
};

test("cascading task deletes do not fail when the checklist row is already gone", () => {
  const taskGuard = body("bluedeck_guard_checklist_item_delete_integrity");
  assert.doesNotMatch(taskGuard, /23503|if not found/);
  assert.match(taskGuard, /if found and \([\s\S]*?'completed'[\s\S]*?source_completed_at is not null[\s\S]*?'42501'/);
});

test("completed checklists stay protected and task identifiers are recorded first", () => {
  const checklistGuard = body("bluedeck_guard_checklist_delete_integrity");
  const blocked = checklistGuard.indexOf("'42501'");
  const recorded = checklistGuard.indexOf("insert into private.bluedeck_checklist_item_tombstones");
  assert.ok(blocked > 0 && recorded > blocked);
  assert.match(checklistGuard, /select item\.id, old\.yacht_id, auth\.uid\(\), 'item-delete'/);
});
