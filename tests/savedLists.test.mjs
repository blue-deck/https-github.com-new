import assert from "node:assert/strict";
import test from "node:test";
import {
  captain,
  crew,
  daysFromNow,
  jobId,
  jobRow,
  postingAccount,
} from "./helpers/jobs.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const crewProfileId = "40000000-0000-4000-8000-000000000001";
const otherProfileId = "40000000-0000-4000-8000-000000000002";

const quiet = (t) => t.mock.method(console, "error", () => {});

async function ask(path, method, database, { userId, params = {}, mocks }) {
  const response = await loadModule(path, {
    ...signedInMocks(database),
    "next/server": { NextResponse: Response },
    ...mocks,
  })[method](memberRequest(method, { userId }), {
    params: Promise.resolve(params),
  });
  return [response.status, await response.json()];
}

test("a member saves an open job post once and takes it off again", async () => {
  const path = "app/api/jobs/[id]/saved/route.ts";
  const database = fakeDatabase(
    { job_posts: [jobRow()], saved_job_posts: [] },
    {
      onRpc: (_, { p_job_post_ids: ids }) => ({
        data: ids.map((id) => ({ job_post_id: id })),
        error: null,
      }),
    },
  );
  const change = (method, id = jobId, userId = crew) =>
    ask(path, method, database, { userId, params: { id } });

  assert.deepEqual(await change("PUT"), [200, { ok: true, saved: true }]);
  assert.deepEqual(await change("PUT"), [200, { ok: true, saved: true }]);
  assert.deepEqual(await database.from("saved_job_posts"), {
    data: [{ user_id: crew, job_post_id: jobId }],
    error: null,
    count: 1,
    status: 200,
  });
  // Another member's list is another list.
  await change("PUT", jobId, captain);
  assert.deepEqual(await change("DELETE"), [200, { ok: true, saved: false }]);
  assert.deepEqual(await change("DELETE"), [200, { ok: true, saved: false }]);
  const left = await database.from("saved_job_posts");
  assert.deepEqual(left.data, [{ user_id: captain, job_post_id: jobId }]);

  assert.equal((await change("PUT", jobId, ""))[0], 401);
  assert.equal((await change("PUT", "not-a-job"))[0], 404);
});

test("only a job post that is online can be saved", async () => {
  const save = (row, visible = true) =>
    ask(
      "app/api/jobs/[id]/saved/route.ts",
      "PUT",
      fakeDatabase(
        { job_posts: [jobRow(row)] },
        {
          onRpc: () => ({
            data: visible ? [{ job_post_id: jobId }] : [],
            error: null,
          }),
        },
      ),
      { userId: crew, params: { id: jobId } },
    );
  assert.equal((await save({}))[0], 200);
  for (const answer of [
    await save({ status: "draft", published_at: null, closes_at: null }),
    await save({ closes_at: daysFromNow(-1) }),
    // The employer lost the right to publish.
    await save({}, false),
  ]) {
    assert.deepEqual([answer[0], answer[1].code], [404, "job_not_found"]);
  }
});

test("a full list says so, a broken one asks to try again", async (t) => {
  quiet(t);
  const save = (code) =>
    ask(
      "app/api/jobs/[id]/saved/route.ts",
      "PUT",
      fakeDatabase(
        { job_posts: [jobRow()] },
        {
          fail: { saved_job_posts: code },
          onRpc: () => ({ data: [{ job_post_id: jobId }], error: null }),
        },
      ),
      { userId: crew, params: { id: jobId } },
    );
  const [status, full] = await save("54000");
  assert.deepEqual([status, full.code], [409, "list_full"]);
  assert.equal((await save("XX000"))[0], 500);

  const [listStatus, broken] = await ask(
    "app/api/jobs/saved/route.ts",
    "GET",
    fakeDatabase({}, { fail: { saved_job_posts: "XX000" } }),
    { userId: crew },
  );
  assert.equal(listStatus, 500);
  assert.match(broken.error, /could not be loaded/);
});

test("saved job posts that closed stay on the list and say why", async () => {
  const closed = (id, reason) =>
    jobRow({
      id,
      status: "closed",
      closure_reason: reason,
      closed_at: daysFromNow(-1),
    });
  const ids = [1, 2, 3, 4, 5].map(
    (index) => `50000000-0000-4000-8000-00000000000${index}`,
  );
  const saved = [
    jobRow({ id: ids[0] }),
    closed(ids[1], "filled"),
    closed(ids[2], "expired"),
    // Its hour has come, but the clock that closes posts has not run yet.
    jobRow({ id: ids[3], closes_at: daysFromNow(-0.001) }),
    jobRow({ id: ids[4] }),
  ].map((job) => ({ user_id: crew, job }));
  const [status, { jobs }] = await ask(
    "app/api/jobs/saved/route.ts",
    "GET",
    fakeDatabase(
      { saved_job_posts: [...saved, { user_id: captain, job: jobRow() }] },
      // The employer of the last one may not publish at the moment.
      { onRpc: () => ({ data: [{ job_post_id: ids[0] }], error: null }) },
    ),
    { userId: crew },
  );
  assert.equal(status, 200);
  assert.deepEqual(
    jobs.map(({ job, availability }) => [job.id, availability]),
    [
      [ids[0], "active"],
      [ids[1], "filled"],
      [ids[2], "expired"],
      [ids[3], "expired"],
      [ids[4], "unavailable"],
    ],
  );
  assert.equal(jobs[0].job.position, "Stewardess");
  assert.equal("created_by" in jobs[0].job, false);
});

/** The directory with one visible person and one who left it. */
const visiblePerson = { profile: { id: crewProfileId }, account: { id: crew } };
const directory = {
  "app/lib/findCrewData.ts": {
    loadEligiblePublicCrewContext: async (crewId) =>
      crewId === "3A77719F" ? visiblePerson : null,
    loadCrewCvContext: async (crewId) =>
      ({
        "3A77719F": visiblePerson,
        "55DF22F1": {
          profile: { id: otherProfileId },
          account: { id: "22222222-2222-4222-8222-000000000009" },
        },
      })[crewId] || null,
    listDiscoverableCrewCards: async (profileIds) =>
      profileIds
        .filter((id) => id === crewProfileId)
        .map(() => ({ crewId: "3A77719F", displayName: "M•••• I••••" })),
  },
};

function hiringDatabase(rows = [], blocks = []) {
  const account = (userId, role) => ({
    ...postingAccount(userId, { account_role: role }),
    plan_code: "free",
    entitlement_source: "self_service",
  });
  return fakeDatabase(
    {
      saved_crew_profiles: rows,
      marketplace_entitlements: [
        account(captain, "captain"),
        account(crew, "crew"),
      ],
    },
    {
      onRpc: (name, { p_user_id: user, p_other_user_id: other }) => {
        assert.equal(name, "bluedeck_member_is_out_of_reach");
        return {
          data: blocks.some(
            (pair) => pair.includes(user) && pair.includes(other),
          ),
          error: null,
        };
      },
    },
  );
}

test("accounts that hire keep a list of crew, others do not", async () => {
  const path = "app/api/find-crew/[crewId]/saved/route.ts";
  const database = hiringDatabase();
  const change = (method, crewId, userId = captain) =>
    ask(path, method, database, {
      userId,
      params: { crewId },
      mocks: directory,
    });

  assert.deepEqual(await change("PUT", "3A77719F"), [
    200,
    { ok: true, saved: true },
  ]);
  assert.deepEqual(database.writes[0].rows, [
    { user_id: captain, crew_profile_id: crewProfileId },
  ]);
  // Nobody can be saved who is not in the directory.
  assert.equal((await change("PUT", "55DF22F1"))[0], 404);
  assert.equal((await change("PUT", "AAAAAAAA"))[0], 404);
  const [status, answer] = await change("PUT", "3A77719F", crew);
  assert.deepEqual([status, answer.code], [403, "hiring_account_required"]);
  assert.equal(database.writes.length, 1);
});

test("nobody is saved across a block, but an entry can still be taken off", async () => {
  const database = hiringDatabase(
    [{ user_id: captain, crew_profile_id: crewProfileId }],
    [[crew, captain]],
  );
  const change = (method) =>
    ask("app/api/find-crew/[crewId]/saved/route.ts", method, database, {
      userId: captain,
      params: { crewId: "3A77719F" },
      mocks: directory,
    });

  const [status, answer] = await change("PUT");
  assert.deepEqual([status, answer.error], [404, "Crew profile not found."]);
  assert.deepEqual(await change("DELETE"), [200, { ok: true, saved: false }]);
});

test("someone who left the directory is counted and can be taken off", async () => {
  const database = hiringDatabase([
    { user_id: captain, crew_profile_id: otherProfileId },
    { user_id: captain, crew_profile_id: crewProfileId },
  ]);
  const list = () =>
    ask("app/api/find-crew/saved/route.ts", "GET", database, {
      userId: captain,
      mocks: directory,
    });
  assert.deepEqual(await list(), [
    200,
    {
      ok: true,
      crew: [{ crewId: "3A77719F", displayName: "M•••• I••••" }],
      hidden: 1,
    },
  ]);
  const [status] = await ask(
    "app/api/find-crew/[crewId]/saved/route.ts",
    "DELETE",
    database,
    {
      userId: captain,
      params: { crewId: "55DF22F1" },
      mocks: directory,
    },
  );
  assert.equal(status, 200);
  assert.equal((await list())[1].hidden, 0);

  const [refusal] = await ask(
    "app/api/find-crew/saved/route.ts",
    "GET",
    database,
    { userId: crew, mocks: directory },
  );
  assert.equal(refusal, 403);
});
