import assert from "node:assert/strict";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const member = "11111111-1111-4111-8111-111111111111";
const relationshipId = "22222222-2222-4222-8222-222222222222";
const link = { relationshipId, expectedVersion: 3 };

/** `/api/team-couple` in front of a database that gives this answer. */
function team(answer = { data: null, error: null }) {
  const database = fakeDatabase({}, { onRpc: () => answer });
  const route = loadModule(
    "app/api/team-couple/route.ts",
    signedInMocks(database),
  );
  return async (method, body, userId = member) => {
    database.rpcs.length = 0;
    database.rounds = 0;
    const response = await route[method](
      memberRequest(method, { userId, body }),
    );
    assert.match(response.headers.get("cache-control"), /private.*no-store/);
    const text = await response.text();
    assert.doesNotMatch(text, /Private/);
    return {
      status: response.status,
      calls: [...database.rpcs],
      told: database.rounds,
      ...JSON.parse(text),
    };
  };
}

const refused = (code, message = "Private database details") => ({
  data: null,
  error: { code, message },
});
const quiet = (t) => t.mock.method(console, "error", () => {});

test("a couple or team is for members only", async () => {
  const ask = team();
  for (const [method, body] of [
    ["GET"],
    ["POST", { crewId: "3A77719F" }],
    ["PATCH", { ...link, action: "accept" }],
    ["DELETE", { ...link, action: "remove" }],
  ]) {
    const { status, code, calls } = await ask(method, body, null);
    assert.deepEqual([status, code, calls.length], [401, "login_required", 0]);
  }
});

test("a member sees the people of the own team", async (t) => {
  const dashboard = {
    ownCrewId: "3A77719F",
    members: [],
    incomingInvites: [],
    outgoingInvites: [],
  };
  const read = await team({ data: dashboard, error: null })("GET");
  assert.deepEqual([read.status, read.dashboard], [200, dashboard]);
  assert.deepEqual(read.calls, [
    {
      name: "bluedeck_team_couple_dashboard",
      args: { p_actor_user_id: member },
    },
  ]);

  // Yacht owners do not apply for jobs; that is no fault.
  const noted = quiet(t);
  const owner = await team(refused("42501"))("GET");
  assert.deepEqual([owner.status, owner.code], [403, "crew_only"]);
  assert.equal(noted.mock.callCount(), 0);
  for (const answer of [refused("XX000"), { data: {}, error: null }]) {
    assert.equal((await team(answer)("GET")).status, 500);
  }
  assert.equal(noted.mock.callCount(), 2);
});

test("somebody is asked by their Crew ID", async () => {
  const ask = team();
  const asked = await ask("POST", { crewId: " 3a77719f " });
  assert.deepEqual([asked.status, asked.told], [201, 1]);
  assert.deepEqual(asked.calls, [
    {
      name: "bluedeck_invite_team_couple",
      args: {
        p_actor_user_id: member,
        p_recipient_public_crew_id: "3A77719F",
      },
    },
  ]);
  for (const body of [{}, { crewId: "" }, { crewId: "somebody@example.com" }]) {
    const { status, code, calls } = await ask("POST", body);
    assert.deepEqual([status, code, calls.length], [400, "invalid_crew_id", 0]);
  }
});

test("a request that is not possible says why", async (t) => {
  const noted = quiet(t);
  const own = "You cannot invite your own Crew ID.";
  for (const [answer, status, code] of [
    [refused("22023", own), 400, "own_crew_id"],
    [refused("22023"), 404, "not_found"],
    [refused("42501"), 403, "unavailable"],
    [refused("BD002"), 409, "blocked"],
    [refused("23505"), 409, "already_linked"],
    [refused("54000", "Too many are pending."), 409, "too_many_waiting"],
    [refused("54000", "At most eight people."), 409, "team_full"],
  ]) {
    const asked = await team(answer)("POST", { crewId: "3A77719F" });
    assert.deepEqual([asked.status, asked.code], [status, code]);
    assert.equal(asked.told, 0);
  }
  assert.equal(noted.mock.callCount(), 0);
  // Only what nobody expected is written down.
  assert.equal(
    (await team(refused("XX000"))("POST", { crewId: "3A77719F" })).status,
    500,
  );
  assert.equal(noted.mock.callCount(), 1);
});

test("a request is answered, taken back, and a link is ended", async () => {
  const change = team();
  const yes = await change("PATCH", { ...link, action: "accept" });
  assert.deepEqual([yes.status, yes.told], [200, 1]);
  assert.deepEqual(yes.calls, [
    {
      name: "bluedeck_respond_team_couple",
      args: {
        p_actor_user_id: member,
        p_relationship_id: relationshipId,
        p_expected_version: 3,
      },
    },
  ]);
  for (const action of ["cancel", "decline", "remove"]) {
    const ended = await change("DELETE", { ...link, action });
    // Nobody is told that they were turned down.
    assert.deepEqual([ended.status, ended.told], [200, 0]);
    assert.deepEqual(
      [ended.calls[0].name, ended.calls[0].args.p_action],
      ["bluedeck_remove_team_couple", action],
    );
  }

  for (const [method, body] of [
    ["PATCH", link],
    ["PATCH", { ...link, action: "remove" }],
    ["DELETE", { ...link, action: "accept" }],
    ["PATCH", { action: "accept", relationshipId }],
    ["DELETE", { action: "remove", relationshipId: "1", expectedVersion: 3 }],
  ]) {
    const { status, code, calls } = await change(method, body);
    assert.deepEqual([status, code, calls.length], [400, "invalid_request", 0]);
  }
});

test("what has changed in the meantime is not changed again", async (t) => {
  const noted = quiet(t);
  for (const [method, action] of [
    ["PATCH", "accept"],
    ["DELETE", "remove"],
  ]) {
    for (const code of ["22023", "40001", "42501"]) {
      const { status, code: said } = await team(refused(code))(method, {
        ...link,
        action,
      });
      assert.deepEqual([status, said], [409, "changed"]);
    }
  }
  assert.equal(noted.mock.callCount(), 0);
  const full = await team(refused("54000"))("PATCH", {
    ...link,
    action: "accept",
  });
  assert.deepEqual([full.status, full.code], [409, "team_full"]);
});
