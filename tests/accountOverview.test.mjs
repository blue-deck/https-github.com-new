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
const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
const yesterday = new Date(Date.now() - 86_400_000).toISOString();

const team = {
  ownCrewId: "3A77719F",
  members: [],
  incomingInvites: [],
  outgoingInvites: [],
};

/** What `/api/account/overview` answers an account of this kind. */
async function overview(role, { tables = {}, answers = {}, fail } = {}) {
  const works = role === "crew" || role === "captain";
  const database = fakeDatabase(
    {
      crew_profiles: works
        ? [{ id: profileId, user_id: member, notes: "" }]
        : [],
      ...tables,
    },
    {
      fail,
      onRpc: (name) =>
        answers[name] || {
          data: name === "bluedeck_team_couple_dashboard" ? team : [],
          error: null,
        },
    },
  );
  const route = loadModule("app/api/account/overview/route.ts", {
    ...signedInMocks(database),
    "app/lib/accountServer.ts": {
      openAccount: async () => ({ role, profileId: works ? profileId : "" }),
      logAccountFailure: () => {},
    },
    "app/lib/myJobApplicationsServer.ts": {
      listOwnJobApplications: async () => ({
        ok: true,
        applications: [
          { status: "submitted", job: { jobAvailability: "active" } },
          { status: "shortlisted", job: { jobAvailability: "expired" } },
          { status: "rejected", job: { jobAvailability: "active" } },
          { status: "withdrawn", job: { jobAvailability: "active" } },
        ],
      }),
    },
  });
  const response = await route.GET(memberRequest("GET", { userId: member }));
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  const { ok, ...parts } = await response.json();
  return { ok, parts, rpcs: database.rpcs.map(({ name }) => name) };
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
  const crew = ["applications", "deck", "invitations", "photos", "profile"];
  const manager = ["jobPosts", "yachts"];
  assert.deepEqual(known((await overview("crew")).parts), [...crew, "team"]);
  assert.deepEqual(
    known((await overview("captain")).parts),
    [...crew, ...manager, "team"].sort(),
  );
  for (const role of ["owner", "management"]) {
    const { parts, rpcs } = await overview(role);
    assert.deepEqual(known(parts), manager, role);
    assert.ok(!rpcs.includes("bluedeck_team_couple_dashboard"));
  }
});

test("a captain finds yachts, job posts and applications counted", async () => {
  const post = (status, closes_at, created_by = member) => ({
    status,
    closes_at,
    created_by,
  });
  const { parts } = await overview("captain", {
    tables: {
      yachts: [
        { name: " M/Y Aurora ", owner_id: member },
        { name: "M/Y Somebody else", owner_id: "other" },
      ],
      job_posts: [
        post("published", tomorrow),
        // It ended, but nobody has closed it yet.
        post("published", yesterday),
        post("draft", null),
        post("published", tomorrow, "other"),
      ],
      crew_portfolio_photos: [
        { crew_profile_id: profileId },
        { crew_profile_id: profileId },
        { crew_profile_id: "other" },
      ],
    },
    answers: {
      bluedeck_job_application_counts: {
        data: [{ new_application_count: 2 }, { new_application_count: "1" }],
        error: null,
      },
    },
  });
  assert.deepEqual(parts.yachts, ["M/Y Aurora"]);
  assert.deepEqual(parts.jobPosts, { online: 1, fresh: 3 });
  assert.equal(parts.photos, 2);
  // Whatever was decided or taken back is over.
  assert.equal(parts.applications, 2);
  assert.deepEqual(
    [parts.profile.complete, typeof parts.profile.completion],
    [false, "number"],
  );
});

test("what cannot be read leaves the rest standing", async (t) => {
  const noted = t.mock.method(console, "error", () => {});
  const { ok, parts } = await overview("captain", {
    fail: { yachts: "offline" },
    answers: {
      bluedeck_team_couple_dashboard: {
        data: null,
        error: { code: "XX000", message: "broken" },
      },
    },
  });
  assert.equal(ok, true);
  assert.deepEqual([parts.yachts, parts.team], [null, null]);
  assert.deepEqual(parts.jobPosts, { online: 0, fresh: 0 });
  assert.equal(noted.mock.callCount(), 2);
});
