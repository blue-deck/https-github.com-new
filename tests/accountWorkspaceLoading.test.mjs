import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { isExpiredAuthSession } from "../app/lib/authSessionErrors.ts";

const root = new URL("../", import.meta.url);
const user = { id: "11111111-1111-4111-8111-111111111111", email: "crew@example.com", user_metadata: { full_name: "New Crew" }, app_metadata: {} };
const capabilities = { role: "crew", canUseCrewWorkspace: true };

// Execute the actual page load/event functions. Their browser, network and
// state boundaries are injected so failed requests cannot be mistaken for
// successful empty records or a reduced account role.
function pageFunction(file, name, context) {
  const source = ts.createSourceFile(file, readFileSync(new URL(file, root), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let declaration;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) declaration = node;
    else ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(declaration, `${name} exists`);
  const code = ts.transpileModule(declaration.getText(source), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  return new Function(...Object.keys(context), `${code}\nreturn ${name};`)(...Object.values(context));
}

function harness(options = {}) {
  const state = {};
  const queries = [];
  const redirects = [];
  const supabase = {
    auth: {
      getUser: async () => options.authResult || ({ data: { user }, error: null }),
      getSession: async () => ({ data: { session: { access_token: "test-session" } } }),
    },
    from(table) {
      const entry = { table, mutation: false };
      queries.push(entry);
      return {
        select() { return this; }, eq() { return this; },
        insert() { entry.mutation = true; return this; },
        async maybeSingle() {
          if (options.query) return options.query(table, false);
          return { data: table === "profiles" ? { id: user.id, role: "crew", full_name: "New Crew" } : { id: "crew-profile", user_id: user.id, full_name: "New Crew" }, error: null };
        },
        async single() { return options.query?.(table, true) || { data: { id: "created-profile" }, error: null }; },
      };
    },
  };
  const context = {
    supabase,
    isExpiredAuthSession,
    askToLogIn: () => redirects.push("/login"),
    accountAddress: "/api/account/capabilities",
    async memberApi(address) {
      assert.equal(address, "/api/account/capabilities");
      return options.capabilities ? options.capabilities() : capabilities;
    },
    window: { location: { hash: "", replace: (path) => redirects.push(path), set href(path) { redirects.push(path); } } },
    process: { env: {} },
    fetch: async () => Response.json({ ok: true }),
    signCrewPortfolioReference: async () => "",
    resolveSupabaseUrl: () => "https://test.supabase.co",
    normalizeProfile: (profile) => profile,
    storedPhotoRef: { current: "" },
    loadRelated: async () => {},
  };
  for (const [setter, key] of Object.entries({
    setLoading: "loading", setLoadFailed: "loadFailed", setProfile: "profile", setSavedProfile: "savedProfile",
  })) context[setter] = (value) => { state[key] = typeof value === "function" ? value(state[key]) : value; };
  return { state, queries, redirects, context };
}

test("profile account lookup failure stays retryable instead of redirecting away", async () => {
  const fixture = harness({ capabilities: async () => { throw new Error("no connection"); } });
  await pageFunction("app/[lang]/profile/page.tsx", "loadProfile", fixture.context)();
  assert.equal(fixture.state.loadFailed, true);
  assert.equal(fixture.state.loading, false);
  assert.deepEqual(fixture.redirects, []);
  assert.equal(fixture.queries.length, 0);
});

test("the profile opens for its owner, and only where there is one", async () => {
  const fixture = harness();
  await pageFunction("app/[lang]/profile/page.tsx", "loadProfile", fixture.context)();
  assert.equal(fixture.state.loadFailed, false);
  assert.equal(fixture.state.loading, false);
  assert.equal(fixture.state.profile.user_id, user.id);

  const owner = harness({ capabilities: async () => ({ role: "owner", canUseCrewWorkspace: false }) });
  await pageFunction("app/[lang]/profile/page.tsx", "loadProfile", owner.context)();
  assert.deepEqual(owner.redirects, ["/dashboard"]);
  assert.equal(owner.queries.length, 0);
});

test("a missing or unreadable profile cannot create a duplicate or expose a phantom editor", async () => {
  for (const missingProfile of [false, true]) {
    const fixture = harness({ query: async (_table, mutation) => ({
      data: null,
      error: missingProfile && !mutation ? null : { message: "new row violates row-level security policy" },
    }) });
    await pageFunction("app/[lang]/profile/page.tsx", "loadProfile", fixture.context)();
    assert.equal(fixture.state.loadFailed, true);
    assert.equal(fixture.state.loading, false);
    assert.equal(fixture.state.profile, undefined);
    assert.equal(fixture.state.savedProfile, undefined);
    assert.equal(fixture.queries.some((query) => query.mutation), false);
  }
});

test("a profile is never written into the account of somebody else", async () => {
  const fixture = harness();
  const said = [];
  const save = pageFunction("app/[lang]/profile/page.tsx", "persistProfile", {
    ...fixture.context, anotherAccount: "another account", notify: { error: (text) => said.push(text) },
  });
  // Somebody else has logged in in another window since this page was opened.
  const theirs = { id: "crew-profile", user_id: "22222222-2222-4222-8222-222222222222" };
  assert.equal(await save(theirs, 1, {}), false);
  assert.deepEqual(said, ["another account"]);
  assert.equal(fixture.queries.length, 0);
});

test("expired sessions return to login while auth network failures remain retryable", async () => {
  for (const error of [
    { name: "AuthSessionMissingError", status: 400 },
    { name: "AuthApiError", status: 401 },
    { name: "AuthApiError", status: 400, code: "session_expired" },
  ]) {
    const fixture = harness({ authResult: { data: { user: null }, error } });
    await pageFunction("app/[lang]/profile/page.tsx", "loadProfile", fixture.context)();
    assert.deepEqual(fixture.redirects, ["/login"]);
    assert.equal(fixture.state.loading, true);
    assert.equal(fixture.state.loadFailed, false);
    assert.equal(fixture.queries.length, 0);
  }
  const fixture = harness({ authResult: { data: { user: null }, error: { name: "AuthRetryableFetchError", status: 503 } } });
  await pageFunction("app/[lang]/profile/page.tsx", "loadProfile", fixture.context)();
  assert.equal(fixture.redirects.length, 0);
  assert.equal(fixture.state.loading, false);
  assert.equal(fixture.state.loadFailed, true);
});
