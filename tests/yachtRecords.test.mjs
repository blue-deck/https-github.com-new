import assert from "node:assert/strict";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";
import { fileBehind } from "./helpers/photos.mjs";

const captain = "10000000-0000-4000-8000-000000000001";
const deckhand = "10000000-0000-4000-8000-000000000002";
const stranger = "10000000-0000-4000-8000-000000000003";
const captainProfile = "40000000-0000-4000-8000-000000000001";
const deckhandProfile = "40000000-0000-4000-8000-000000000002";
const yachtId = "20000000-0000-4000-8000-000000000001";
const engine = "50000000-0000-4000-8000-000000000001";
const item = "50000000-0000-4000-8000-000000000002";
const newId = "60000000-0000-4000-8000-000000000001";
const photoId = "60000000-0000-4000-8000-000000000002";

const quiet = (t) => t.mock.method(console, "error", () => {});
const written = {
  yacht_id: yachtId,
  created_by: deckhand,
  created_at: "2026-12-01T08:00:00Z",
  changed_by: deckhand,
  changed_at: "2026-12-01T08:00:00Z",
};

/** A yacht with a captain, a deckhand, and something in every book. */
function yacht({ tables = {}, ...options } = {}) {
  return fakeDatabase(
    {
      yachts: [{ id: yachtId, owner_id: captain, name: "M/Y Aurora" }],
      profiles: [
        { id: captain, full_name: "Kaan Demir", role: "captain" },
        { id: deckhand, full_name: "Elif Kaya", role: "crew" },
      ],
      crew_profiles: [
        { id: captainProfile, user_id: captain, full_name: "Kaan Demir" },
        { id: deckhandProfile, user_id: deckhand, full_name: "Elif Kaya" },
      ],
      yacht_crew_memberships: [
        {
          id: "M1",
          yacht_id: yachtId,
          crew_profile_id: deckhandProfile,
          position: "Deckhand",
          status: "active",
          crew_profiles: { full_name: "Elif Kaya" },
        },
      ],
      yacht_equipment: [
        {
          ...written,
          id: engine,
          kind: "engine",
          name: "Main engine",
          hours: 1240.5,
          hours_on: "2026-12-20",
          changed_by: captain,
          changed_at: "2026-12-20T08:00:00Z",
        },
      ],
      yacht_items: [
        {
          ...written,
          id: item,
          name: "Oil filter",
          category: "spares",
          unit: "piece",
          quantity: 1,
          minimum: 2,
          to_buy: 0,
        },
      ],
      yacht_expenses: [
        {
          ...written,
          id: "X1",
          day: "2026-12-10",
          amount: 20,
          currency: "EUR",
          category: "marina",
        },
        {
          ...written,
          id: "X2",
          day: "2026-12-11",
          amount: 900,
          currency: "EUR",
          category: "fuel",
          created_by: captain,
        },
      ],
      yacht_record_photos: [
        {
          id: photoId,
          yacht_id: yachtId,
          expense_id: "X1",
          path: `${yachtId}/${photoId}.webp`,
          stage: "before",
          added_by: deckhand,
        },
      ],
      ...tables,
    },
    { onRpc: () => ({ data: { ok: true }, error: null }), ...options },
  );
}

const addresses = {
  "new record": ["records/[kind]", {}],
  record: ["records/[kind]/[recordId]", { recordId: newId }],
  maintenance: ["maintenance", {}],
  machine: ["maintenance/[equipmentId]", { equipmentId: engine }],
  hours: ["maintenance/hours", {}],
  stock: ["inventory", {}],
  item: ["inventory/[itemId]", { itemId: item }],
  logbook: ["logbook", {}],
  expenses: ["expenses", {}],
  rest: ["rest", {}],
};

async function ask(
  method,
  name,
  { as = deckhand, kind, body, query, on = yacht() } = {},
) {
  const later = [];
  const [path, params] = addresses[name];
  const response = await loadModule(`app/api/yachts/[id]/${path}/route.ts`, {
    ...signedInMocks(on),
    "next/server": { NextResponse: Response, after: (job) => later.push(job) },
  })[method](memberRequest(method, { userId: as, body, query }), {
    params: Promise.resolve({ id: yachtId, kind, ...params }),
  });
  const { code, ...answer } = await response.json();
  return { status: response.status, code, answer, later, database: on };
}

/** What the database was asked to write for this record. */
async function saved(kind, body) {
  const { status, code, database } = await ask("POST", "new record", {
    kind,
    body: { id: newId, ...body },
  });
  return status === 201 ? database.rpcs[0].args.p_change : code;
}

test("every kind of record is written down with what the database needs", async () => {
  const { status, database } = await ask("POST", "new record", {
    kind: "equipment",
    body: {
      id: newId,
      kind: "engine",
      name: "  Main engine ",
      serialNumber: "2006",
      hours: 1240.55,
      // Neither of these is the page's to say.
      createdBy: stranger,
      yachtId: "1",
    },
  });
  assert.equal(status, 201);
  assert.deepEqual(database.rpcs, [
    {
      name: "bluedeck_save_yacht_record",
      args: {
        p_user_id: deckhand,
        p_yacht_id: yachtId,
        p_kind: "equipment",
        p_id: newId,
        p_is_new: true,
        p_change: {
          kind: "engine",
          name: "Main engine",
          serial_number: "2006",
          hours: 1240.5,
        },
      },
    },
  ]);

  assert.deepEqual(
    await saved("service", {
      equipmentId: engine,
      title: "Oil",
      everyMonths: 12,
      everyHours: null,
      personId: deckhandProfile,
    }),
    {
      equipment_id: engine,
      title: "Oil",
      every_months: 12,
      every_hours: null,
      assigned_to: deckhandProfile,
    },
  );
  assert.deepEqual(
    await saved("item", { name: "Rope", category: "deck", minimum: 0 }),
    // Nothing at least is no minimum.
    { name: "Rope", category: "deck", minimum: null },
  );
  assert.deepEqual(
    await saved("log", {
      kind: "voyage",
      day: "2026-12-22",
      startsAt: "08:30",
      endsAt: "",
      takingPart: [deckhandProfile, deckhandProfile],
      engineHours: [{ id: engine, name: "Main engine", hours: 1241.04 }],
    }),
    {
      kind: "voyage",
      day: "2026-12-22",
      starts_at: "08:30",
      ends_at: null,
      taking_part: [deckhandProfile],
      engine_hours: [{ id: engine, name: "Main engine", hours: 1241 }],
    },
  );
});

test("what does not make sense is refused by the name of its field", async () => {
  const expense = {
    day: "2026-12-22",
    amount: 12.5,
    currency: "EUR",
    category: "fuel",
  };
  assert.equal((await saved("expense", expense)).amount, 12.5);
  for (const [kind, body, code] of [
    ["equipment", { kind: "engine" }, "invalid_name"],
    ["equipment", { kind: "sail boat", name: "X" }, "invalid_kind"],
    ["equipment", { kind: "engine", name: "X", hours: -1 }, "invalid_hours"],
    ["equipment", { kind: "engine", name: "X", hours: "12" }, "invalid_hours"],
    ["service", { title: "Oil", equipmentId: "engine" }, "invalid_equipmentId"],
    ["log", { kind: "note", day: "2026-02-30" }, "invalid_day"],
    [
      "log",
      { kind: "note", day: "2026-02-20", startsAt: "24:00" },
      "invalid_startsAt",
    ],
    [
      "log",
      { kind: "note", day: "2026-02-20", takingPart: ["me"] },
      "invalid_takingPart",
    ],
    [
      "log",
      { kind: "note", day: "2026-02-20", engineHours: [{}] },
      "invalid_engineHours",
    ],
    ["expense", { ...expense, amount: 0 }, "invalid_amount"],
    ["expense", { ...expense, currency: "eur" }, "invalid_currency"],
    ["item", { name: "X", category: "deck", unit: "barrel" }, "invalid_unit"],
    ["party", { name: "X" }, "record_not_found"],
  ]) {
    assert.equal(await saved(kind, body), code, JSON.stringify([kind, body]));
  }
  const { code } = await ask("POST", "new record", {
    kind: "item",
    body: { id: "1", name: "X", category: "deck" },
  });
  assert.equal(code, "invalid_request");
});

test("a change sends only what was changed", async () => {
  const { status, database } = await ask("PATCH", "record", {
    kind: "item",
    body: { place: "Galley", expiresOn: null },
  });
  assert.equal(status, 200);
  const { p_is_new: isNew, p_change: change, p_id: id } = database.rpcs[0].args;
  assert.deepEqual(
    [isNew, id, change],
    [false, newId, { place: "Galley", expires_on: null }],
  );
});

test("why something was refused is said, and nothing about the database", async (t) => {
  quiet(t);
  for (const [answer, status, code] of [
    [{ data: { ok: false, reason: "not_allowed" } }, 403, "not_allowed"],
    [{ data: { ok: false, reason: "limit" } }, 409, "limit"],
    [{ data: { ok: false, reason: "not_found" } }, 404, "record_not_found"],
    [{ data: null, error: { code: "XX000", message: "Secret" } }, 500],
  ]) {
    for (const method of ["PATCH", "DELETE"]) {
      const got = await ask(method, "record", {
        kind: "log",
        body: method === "PATCH" ? { details: "X" } : undefined,
        on: yacht({ onRpc: () => ({ error: null, ...answer }) }),
      });
      assert.deepEqual([got.status, got.code], [status, code]);
      assert.doesNotMatch(JSON.stringify(got.answer), /Secret/);
    }
  }
  const gone = await ask("DELETE", "record", { kind: "log" });
  assert.deepEqual([gone.status, gone.later.length], [200, 1]);
});

test("the hour meters are written down together", async () => {
  const send = async (hours, day = "2026-12-22") => {
    const { status, code, database } = await ask("PUT", "hours", {
      body: { day, hours },
    });
    return status === 200 ? database.rpcs[0].args : code;
  };
  assert.deepEqual(await send({ [engine]: 1241 }), {
    p_user_id: deckhand,
    p_yacht_id: yachtId,
    p_hours: { [engine]: 1241 },
    p_day: "2026-12-22",
  });
  assert.equal(await send({}), "invalid_hours");
  assert.equal(await send({ engine: 12 }), "invalid_hours");
  assert.equal(await send({ [engine]: "12" }), "invalid_hours");
  assert.equal(await send({ [engine]: 12 }, "today"), "invalid_day");
});

test("everybody on board opens the equipment, and nobody else", async () => {
  const { answer } = await ask("GET", "maintenance");
  const [{ name, hours, mayEdit, mayDelete, createdBy, changedBy }] =
    answer.equipment;
  assert.deepEqual(
    [name, hours, mayEdit, mayDelete],
    ["Main engine", 1240.5, true, true],
  );
  // Changed by somebody else since then.
  assert.deepEqual([createdBy, changedBy], ["Elif Kaya", "Kaan Demir"]);
  assert.deepEqual(
    answer.people.map(({ name, isCaptain }) => [name, isCaptain]),
    [
      ["Kaan Demir", true],
      ["Elif Kaya", false],
    ],
  );
  const machine = await ask("GET", "machine");
  assert.equal(machine.answer.equipment.name, "Main engine");
  const none = await ask("GET", "machine", {
    on: yacht({ tables: { yacht_equipment: [] } }),
  });
  assert.deepEqual([none.status, none.code], [404, "record_not_found"]);
  for (const name of Object.keys(addresses).slice(2)) {
    if (name === "hours") continue;
    const { status } = await ask("GET", name, { as: stranger });
    assert.equal(status, 404, name);
  }
});

test("the stock changes by what is taken, added and counted", async () => {
  const { answer } = await ask("GET", "stock");
  assert.deepEqual([answer.items[0].quantity, answer.items[0].minimum], [1, 2]);
  const change = async (body) => {
    const got = await ask("POST", "item", {
      body: { id: newId, ...body },
      on: yacht({
        onRpc: () => ({
          data: { ok: true, quantity: "4.00", toBuy: "0" },
          error: null,
        }),
      }),
    });
    return got.status === 200
      ? [got.answer.quantity, got.answer.toBuy, got.database.rpcs[0].args]
      : got.code;
  };
  assert.deepEqual(await change({ kind: "added", amount: 3 }), [
    4,
    0,
    {
      p_user_id: deckhand,
      p_yacht_id: yachtId,
      p_item_id: item,
      p_id: newId,
      p_kind: "added",
      p_amount: 3,
    },
  ]);
  assert.equal(await change({ kind: "lost", amount: 3 }), "invalid_request");
  assert.equal(await change({ kind: "used", amount: null }), "invalid_amount");
  assert.equal(await change({ kind: "used", amount: -3 }), "invalid_amount");
});

test("the crew sees its own expenses, the captain all of them", async () => {
  const months = { query: "?month=2026-12" };
  const own = await ask("GET", "expenses", months);
  assert.deepEqual(
    own.answer.expenses.map(({ id }) => id),
    ["X1"],
  );
  assert.equal(
    fileBehind(own.answer.expenses[0].photos[0].link),
    `yacht-records/${yachtId}/${photoId}.webp`,
  );
  const all = await ask("GET", "expenses", { as: captain, ...months });
  assert.deepEqual(all.answer.expenses.map(({ id }) => id).sort(), [
    "X1",
    "X2",
  ]);
  assert.equal(all.answer.firstMonth, "2026-12");
  const other = await ask("GET", "expenses", { query: "?month=2026-11" });
  assert.deepEqual(
    [other.answer.month, other.answer.expenses],
    ["2026-11", []],
  );
});

const night = "0".repeat(48);
const rested = (day, change) => ({
  yacht_id: yachtId,
  crew_profile_id: deckhandProfile,
  day,
  work: night,
  note: "",
  changed_by: deckhand,
  ...change,
});

test("hours of rest are the person's and the captain's to see", async () => {
  const on = () =>
    yacht({
      tables: {
        yacht_rest_days: [
          rested("2026-12-01"),
          rested("2026-12-02", { changed_by: captain }),
          rested("2026-12-01", { crew_profile_id: captainProfile }),
        ],
        yacht_rest_months: [
          {
            yacht_id: yachtId,
            crew_profile_id: deckhandProfile,
            month: "2026-12-01",
            confirmed_at: "2026-12-31T10:00:00Z",
            approved_at: null,
            approved_by: null,
          },
        ],
      },
    });
  const query = "?month=2026-12";
  const own = await ask("GET", "rest", { query, on: on() });
  assert.deepEqual(
    own.answer.people.map(({ name, days }) => [name, days.length]),
    [["Elif Kaya", 2]],
  );
  const [{ days, agreement }] = own.answer.people;
  // It is only said when somebody else has written it.
  assert.deepEqual(
    days.map(({ changedBy }) => changedBy),
    ["", "Kaan Demir"],
  );
  assert.equal(agreement.confirmedAt, "2026-12-31T10:00:00Z");

  const all = await ask("GET", "rest", { as: captain, query, on: on() });
  assert.deepEqual(
    all.answer.people.map(({ name, days }) => [name, days.length]),
    [
      ["Kaan Demir", 1],
      ["Elif Kaya", 2],
    ],
  );
});

test("days of rest are written and a month is agreed to", async () => {
  const profileId = deckhandProfile;
  const put = async (days) => {
    const { status, code, database } = await ask("PUT", "rest", {
      body: { profileId, days },
    });
    return status === 200 ? database.rpcs[0].args : code;
  };
  assert.deepEqual(
    await put([{ day: "2026-12-01", work: night, note: " Day off " }]),
    {
      p_user_id: deckhand,
      p_yacht_id: yachtId,
      p_crew_profile_id: profileId,
      p_days: [{ day: "2026-12-01", work: night, note: "Day off" }],
    },
  );
  for (const days of [
    [],
    [{ day: "2026-12-01", work: "01" }],
    [{ work: night }],
    Array.from({ length: 32 }, () => ({ day: "2026-12-01", work: night })),
  ]) {
    assert.equal(await put(days), "invalid_days");
  }
  const { database } = await ask("POST", "rest", {
    body: { profileId, month: "2026-12" },
  });
  assert.equal(database.rpcs[0].args.p_month, "2026-12-01");
  const wrong = await ask("POST", "rest", { body: { profileId, month: "12" } });
  assert.equal(wrong.code, "invalid_month");
  const nobody = await ask("PUT", "rest", { body: { days: [] } });
  assert.equal(nobody.code, "invalid_profileId");
});

test("a month of the logbook brings what it needs to go on", async () => {
  const entry = (id, day, change) => ({
    ...written,
    id,
    day,
    kind: "drill",
    drill: "fire",
    starts_at: "10:00:00",
    taking_part: [deckhandProfile, stranger],
    engine_hours: [],
    ...change,
  });
  const { answer } = await ask("GET", "logbook", {
    query: "?month=2026-12",
    on: yacht({
      tables: {
        yacht_log_entries: [
          entry("L1", "2026-10-02"),
          entry("L2", "2026-12-02"),
          entry("L3", "2027-01-01"),
        ],
      },
    }),
  });
  assert.deepEqual([answer.month, answer.firstMonth], ["2026-12", "2026-10"]);
  assert.deepEqual(answer.machines, [
    { id: engine, name: "Main engine", hours: 1240.5 },
  ]);
  const [only, ...more] = answer.entries;
  assert.deepEqual([only.id, only.startsAt, more.length], ["L2", "10:00", 0]);
  // Somebody whose account is gone has no name any more.
  assert.deepEqual(
    only.takingPart.map(({ name }) => name),
    ["Elif Kaya", ""],
  );
});

test("the page of a yacht counts what waits in every part", async () => {
  const today = "2026-12-31";
  const service = (id, change) => ({
    ...written,
    id,
    title: id,
    equipment_id: engine,
    assigned_to: null,
    every_hours: null,
    next_due_on: null,
    next_due_hours: null,
    yacht_equipment: { name: "Main engine", kind: "engine", hours: 1240.5 },
    ...change,
  });
  const on = () =>
    yacht({
      tables: {
        yacht_services: [
          service("late", { next_due_on: "2026-12-30" }),
          service("soon", {
            every_hours: 250,
            next_due_hours: 1250,
            assigned_to: deckhandProfile,
          }),
          service("later", {
            next_due_on: "2027-12-30",
            assigned_to: deckhandProfile,
          }),
        ],
        yacht_log_entries: [
          { ...written, id: "L1", day: "2026-12-02", distance: 40.5 },
          { ...written, id: "L2", day: "2026-11-02", distance: 10 },
        ],
        yacht_rest_days: [
          rested("2026-12-29", { work: "1".repeat(48) }),
          rested("2026-12-28"),
        ],
      },
    });
  const open = async (as) => {
    const database = on();
    const route = loadModule("app/api/yachts/[id]/route.ts", {
      ...signedInMocks(database),
      "next/server": { NextResponse: Response, after() {} },
    });
    const response = await route.GET(
      memberRequest("GET", { userId: as, query: `?today=${today}` }),
      { params: Promise.resolve({ id: yachtId }) },
    );
    assert.equal(response.status, 200);
    return response.json();
  };
  const { summary, mine } = await open(captain);
  assert.deepEqual(summary.maintenance, { services: 3, late: 1, soon: 1 });
  assert.deepEqual(summary.stock, { items: 1, missing: 1, expired: 0 });
  assert.deepEqual(summary.log, { entries: 1, distance: 40.5 });
  // Yesterday is missing, and the day before was all work.
  assert.deepEqual(summary.rest, { keepers: 1, broken: 1, missing: 1 });
  assert.deepEqual(mine.services, []);

  const crew = await open(deckhand);
  assert.deepEqual(
    crew.mine.services.map(({ title, hours }) => [title, hours]),
    [["soon", 1240.5]],
  );
  assert.equal(crew.summary.captain, null);
});

test("the report of a month is for the captain", async () => {
  addresses.report = ["report", {}];
  const query = "?month=2026-12";
  const crew = await ask("GET", "report", { query });
  assert.deepEqual([crew.status, crew.code], [403, "captain_only"]);
  const { answer } = await ask("GET", "report", {
    as: captain,
    query,
    on: yacht({
      tables: {
        yacht_service_records: [
          {
            ...written,
            title: "Zinc anodes",
            done_on: "2026-12-03",
            yacht_equipment: { name: "Main engine" },
          },
          { ...written, title: "Earlier", done_on: "2026-11-03" },
        ],
        yacht_work_orders: [
          {
            ...written,
            id: "W1",
            title: "Pump",
            status: "done",
            done_at: "2026-12-04T10:00:00Z",
          },
          { ...written, id: "W2", title: "Lamp", status: "open" },
        ],
      },
    }),
  });
  assert.deepEqual(
    answer.servicesDone.map(({ title, equipment }) => [title, equipment]),
    [["Zinc anodes", "Main engine"]],
  );
  const titles = (list) => list.map(({ title }) => title);
  assert.deepEqual(titles(answer.workDone), ["Pump"]);
  assert.deepEqual(titles(answer.workOpen), ["Lamp"]);
  assert.equal(answer.expenses.length, 2);
  assert.equal(answer.crew.length, 2);
});
