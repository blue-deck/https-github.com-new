import assert from "node:assert/strict";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const member = "11111111-1111-4111-8111-111111111111";
const profileId = "22222222-2222-4222-8222-222222222222";

/** What `/api/account/overview` answers an account of this kind. */
async function overview(role, { tables = {}, fail } = {}) {
  const works = role === "crew" || role === "captain";
  const database = fakeDatabase(
    {
      crew_profiles: works ? [{ id: profileId, user_id: member }] : [],
      ...tables,
    },
    { fail, onRpc: () => ({ data: [], error: null }) },
  );
  const route = loadModule("app/api/account/overview/route.ts", {
    ...signedInMocks(database),
    "app/lib/accountServer.ts": {
      openAccount: async () => ({ role, profileId: works ? profileId : "" }),
      logAccountFailure: () => {},
    },
  });
  const response = await route.GET(memberRequest("GET", { userId: member }));
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  const { ok, ...parts } = await response.json();
  return { ok, parts };
}

const known = (parts) =>
  Object.keys(parts)
    .filter((name) => parts[name] !== null)
    .sort();

test("the dashboard needs a login", async () => {
  const { GET } = loadModule(
    "app/api/account/overview/route.ts",
    signedInMocks(fakeDatabase({})),
  );
  assert.equal((await GET(memberRequest("GET"))).status, 401);
});

test("only the areas of an account are looked up", async () => {
  const crew = ["deck", "invitations", "profile"];
  assert.deepEqual(known((await overview("crew")).parts), crew);
  assert.deepEqual(known((await overview("captain")).parts), [
    ...crew,
    "yachts",
  ]);
  for (const role of ["owner", "management"]) {
    assert.deepEqual(known((await overview(role)).parts), ["yachts"], role);
  }
});

test("a captain finds the own yachts and how far the profile is", async () => {
  const { parts } = await overview("captain", {
    tables: {
      yachts: [
        { name: " M/Y Aurora ", owner_id: member },
        { name: "M/Y Somebody else", owner_id: "other" },
      ],
    },
  });
  assert.deepEqual(parts.yachts, ["M/Y Aurora"]);
  assert.deepEqual(parts.profile, { completion: 0, complete: false });
  assert.deepEqual(parts.deck, { yachts: [], toDo: 0 });
});

test("what cannot be read leaves the rest standing", async (t) => {
  const noted = t.mock.method(console, "error", () => {});
  const { ok, parts } = await overview("captain", {
    fail: { yachts: "offline", crew_experiences: "offline" },
  });
  assert.equal(ok, true);
  assert.deepEqual([parts.yachts, parts.profile], [null, null]);
  assert.deepEqual(parts.invitations, []);
  assert.equal(noted.mock.callCount(), 2);
});
