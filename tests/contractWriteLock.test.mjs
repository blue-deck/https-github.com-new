import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const statements = (sql) =>
  sql
    .replace(/--[^\n]*/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();

test("retired contract lock only revokes user insert and update", async () => {
  const sql = statements(await read("supabase/migrations/20261227130000_lock_retired_contract_writes.sql"));

  assert.match(sql, /revoke insert, update on table public\.yacht_contracts from public, anon, authenticated;/);
  assert.match(sql, /'revoke insert, update on table public\.crew_contracts ' 'from public, anon, authenticated'/);

  // No data, tables, functions, triggers, policies or delete protections go away.
  assert.doesNotMatch(sql, /\b(?:drop|delete|truncate|alter table|disable trigger)\b/);
  assert.doesNotMatch(sql, /revoke[^;]*\b(?:select|delete|all)\b/);
  assert.doesNotMatch(sql, /\bgrant\b/);
});

test("rollback restores only the yacht_contracts user write grants", async () => {
  const sql = statements(
    await read("supabase/rollbacks/20261227130000_lock_retired_contract_writes.rollback.sql"),
  );

  assert.match(sql, /grant insert, update on table public\.yacht_contracts to authenticated;/);
  assert.doesNotMatch(sql, /crew_contracts/);
  assert.doesNotMatch(sql, /\b(?:drop|delete|truncate|revoke)\b/);
});
