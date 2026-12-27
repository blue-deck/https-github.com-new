import assert from "node:assert/strict";
import test from "node:test";
import { fakeDatabase, loadModule } from "./helpers/loadModule.mjs";

const ids = {
  owner: "10000000-0000-4000-8000-000000000001",
  crew: "20000000-0000-4000-8000-000000000001",
  stranger: "30000000-0000-4000-8000-000000000001",
  yacht: "40000000-0000-4000-8000-000000000001",
  membership: "50000000-0000-4000-8000-000000000001",
  invited: "50000000-0000-4000-8000-000000000002",
};

function setup(viewer = ids.owner) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "fixture-anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-service";
  const tables = {
    yachts: [{ id: ids.yacht, owner_id: ids.owner, name: "M/Y Deniz" }],
    yacht_crew_memberships: [
      {
        id: ids.membership,
        yacht_id: ids.yacht,
        status: "active",
        position: "Deckhand",
        department: "Deck",
        crew_profiles: { full_name: "Elif Şahin", passport_number: "U1" },
      },
      {
        id: ids.invited,
        yacht_id: ids.yacht,
        status: "pending",
        crew_profiles: { full_name: "Hidden Person", passport_number: "U2" },
      },
    ],
    yacht_checklists: [
      {
        id: "list",
        yacht_id: ids.yacht,
        yacht_checklist_items: [
          { id: "a", completed_by: ids.crew },
          { id: "b", completed_by: "Eski kayıt" },
          { id: "c", completed_by: null },
        ],
      },
    ],
    profiles: [{ id: ids.crew, full_name: "Elif Şahin" }],
  };
  const database = fakeDatabase(tables);
  const route = loadModule("app/api/yachts/[id]/crew-data/route.ts", {
    "@supabase/supabase-js": { createClient: () => database },
    "app/lib/activeBearerServer.ts": {
      authenticateActiveBearer: async () => ({
        ok: true,
        user: { id: viewer },
      }),
    },
  });
  const call = (method, body) =>
    route[method](
      new Request(`https://bluedeck.test/api/yachts/${ids.yacht}/crew-data`, {
        method,
        headers: {
          Authorization: "Bearer session",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
      { params: Promise.resolve({ id: ids.yacht }) },
    );
  return { call, database, tables };
}

test("the captain can change a position without sending a name", async () => {
  const { call, database } = setup();
  const response = await call("PATCH", {
    membershipId: ids.membership,
    position: "Bosun",
    fullName: "Someone Else",
  });
  assert.equal(response.status, 200);
  assert.deepEqual(
    database.writes.map(({ table, values }) => [table, values]),
    [["yacht_crew_memberships", { position: "Bosun", department: "Deck" }]],
    "only the position on this yacht may change",
  );
});

test("unknown positions, other yachts' crew and other members are refused", async () => {
  const { call, database } = setup();
  assert.equal(
    (await call("PATCH", { membershipId: ids.membership, position: "Pirate" }))
      .status,
    400,
  );
  assert.equal(
    (await call("PATCH", { membershipId: ids.stranger, position: "Bosun" }))
      .status,
    404,
  );
  const outsider = setup(ids.stranger);
  for (const response of [
    await outsider.call("GET"),
    await outsider.call("PATCH", {
      membershipId: ids.membership,
      position: "Bosun",
    }),
  ]) {
    assert.equal(response.status, 403);
  }
  assert.equal(outsider.database.writes.length, 0);
  assert.ok(database.writes.every(({ rows }) => rows.length === 0));
});

test("an invited person's profile stays hidden and tasks show a readable name", async () => {
  const { call } = setup();
  const body = await (await call("GET")).json();
  const [active, invited] = body.crew;
  assert.equal(active.crew_profiles.full_name, "Elif Şahin");
  assert.equal(invited.crew_profiles, null);
  assert.deepEqual(
    body.checklists[0].yacht_checklist_items.map(
      (item) => item.completed_by_name,
    ),
    ["Elif Şahin", "Eski kayıt", null],
  );
});
