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
async function overview(role, { tables = {}, yachts = [], fail } = {}) {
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
      openAccount: async () => ({
        role,
        profileId: works ? profileId : "",
        yachts,
      }),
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
  for (const role of ["crew", "captain"]) {
    assert.deepEqual(
      known((await overview(role)).parts),
      ["invitations", "profile", "toDo", "yachts"],
      role,
    );
  }
  for (const role of ["owner", "management"]) {
    assert.deepEqual(known((await overview(role)).parts), ["yachts"], role);
  }
});

test("everybody finds the yachts, what is to do and how far the profile is", async () => {
  const aboard = { crew_profile_id: profileId, status: "active" };
  const mine = { assigned_to: profileId, yacht_id: "Y1" };
  const { parts } = await overview("crew", {
    yachts: [
      { id: "Y1", name: "M/Y Aurora" },
      { id: "Y2", name: "S/Y Poyraz" },
    ],
    tables: {
      yacht_crew_memberships: [{ ...aboard, id: "M1", yacht_id: "Y1" }],
      yacht_checklists: [
        { ...mine, id: "C1", status: "draft" },
        { ...mine, id: "C2", status: "completed" },
        { ...mine, id: "C3", assigned_to: "other", status: "draft" },
        // From a yacht this member has left.
        { ...mine, id: "C4", yacht_id: "Y9", status: "draft" },
      ],
      yacht_work_orders: [
        { id: "W1", assigned_to: profileId, status: "waiting" },
        { id: "W2", assigned_to: profileId, status: "done" },
        { id: "W3", assigned_to: null, status: "open" },
      ],
    },
  });
  assert.deepEqual(parts.yachts, ["M/Y Aurora", "S/Y Poyraz"]);
  assert.deepEqual(parts.profile, { completion: 0, complete: false });
  assert.equal(parts.toDo, 2);
});

test("what cannot be read leaves the rest standing", async (t) => {
  const noted = t.mock.method(console, "error", () => {});
  const { ok, parts } = await overview("captain", {
    yachts: [{ id: "Y1", name: "M/Y Aurora" }],
    fail: { yacht_work_orders: "offline", crew_experiences: "offline" },
  });
  assert.equal(ok, true);
  assert.deepEqual([parts.toDo, parts.profile], [null, null]);
  assert.deepEqual([parts.yachts, parts.invitations], [["M/Y Aurora"], []]);
  assert.equal(noted.mock.callCount(), 2);
});
