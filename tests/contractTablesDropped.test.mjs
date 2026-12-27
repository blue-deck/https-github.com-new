import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const sql = (await readFile(
  new URL("supabase/migrations/20261227140000_drop_retired_contract_tables.sql", root),
  "utf8",
))
  .replace(/--[^\n]*/g, "")
  .replace(/\s+/g, " ")
  .toLowerCase();

test("retired contract tables, guards and helpers are dropped", () => {
  for (const statement of [
    "drop table if exists public.yacht_contracts;",
    "drop table if exists public.crew_contracts;",
    "drop function if exists private.bluedeck_guard_contract_integrity();",
    "drop function if exists private.bluedeck_guard_contract_delete();",
    "drop function if exists private.bluedeck_guard_contract_update();",
    "drop function if exists private.bluedeck_guard_crew_contract_update();",
    "drop function if exists private.bluedeck_guard_signed_contract_delete();",
    "drop function if exists private.bluedeck_is_contract_party(uuid, uuid);",
    "drop constraint if exists yacht_memberships_contract_identity_key;",
  ]) {
    assert.ok(sql.includes(statement), statement);
  }
});

test("the drop never cascades into unrelated objects", () => {
  assert.doesNotMatch(sql, /\bcascade\b/);
  assert.doesNotMatch(sql, /drop table(?! if exists public\.(?:yacht|crew)_contracts;)/);
});
