import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const compiled = ts.transpileModule(readFileSync(
  new URL("../app/api/admin/employer-access/summary/route.ts", import.meta.url), "utf8",
), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function harness({ clients, allowed = true, result = { count: 3, error: null } } = {}) {
  const calls = [];
  const serviceClient = {
    from(table) {
      calls.push(["from", table]);
      return {
        select(columns, options) { calls.push(["select", columns, options]); return this; },
        async eq(column, value) { calls.push(["eq", column, value]); return result; },
      };
    },
  };
  const dependencies = {
    "next/server": {},
    "../../../../lib/employerAccessServer": {
      adminEmployerClients: async () => clients ?? { adminUser: { id: "admin" }, serviceClient },
      logEmployerAccessError() {},
    },
    "../../../../lib/privateApiResponse": { privateNextResponse: { json: (body, init) => Response.json(body, init) } },
    "../../../../lib/requestRateLimitServer": {
      consumeRequestRateLimit: () => ({ allowed, retryAfterSeconds: 60 }),
    },
  };
  const loaded = { exports: {} };
  new Function("require", "module", "exports", compiled)((name) => dependencies[name], loaded, loaded.exports);
  return { GET: loaded.exports.GET, calls };
}

test("only administrators can read the pending request count", async () => {
  const { GET, calls } = harness({ clients: { error: "Platform administrator access is required.", status: 403 } });
  const response = await GET({});
  assert.equal(response.status, 403);
  assert.equal("pending" in await response.json(), false);
  assert.equal(calls.length, 0);
});

test("the summary returns a count without loading applicant records", async () => {
  const { GET, calls } = harness();
  assert.deepEqual(await (await GET({})).json(), { ok: true, pending: 3 });
  assert.deepEqual(calls, [
    ["from", "employer_access"],
    ["select", "id", { count: "exact", head: true }],
    ["eq", "status", "pending"],
  ]);
});

test("rate limits and database errors fail closed", async () => {
  assert.equal((await harness({ allowed: false }).GET({})).status, 429);
  assert.equal((await harness({ result: { count: null, error: { code: "x" } } }).GET({})).status, 500);
});
