import assert from "node:assert/strict";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";
import { fileBehind, picture } from "./helpers/photos.mjs";

const { isWorkLate, sortWork } = loadModule("app/lib/yachtWork.ts");
const { placeFrom, placeIdeas, placeLabel } = loadModule(
  "app/lib/yachtPlaces.ts",
);

const captain = "10000000-0000-4000-8000-000000000001";
const deckhand = "10000000-0000-4000-8000-000000000002";
const stranger = "10000000-0000-4000-8000-000000000003";
const captainProfile = "40000000-0000-4000-8000-000000000001";
const deckhandProfile = "40000000-0000-4000-8000-000000000002";
const yachtId = "20000000-0000-4000-8000-000000000001";
const pump = "50000000-0000-4000-8000-000000000001";
const paint = "50000000-0000-4000-8000-000000000002";
const newId = "60000000-0000-4000-8000-000000000001";
const photoId = "60000000-0000-4000-8000-000000000002";

const quiet = (t) => t.mock.method(console, "error", () => {});

const order = (change) => ({
  id: pump,
  yacht_id: yachtId,
  number: 1,
  kind: "defect",
  title: "Bilge pump is leaking",
  details: "Since this morning",
  department: "Engine",
  place: "Engine room",
  priority: "urgent",
  status: "open",
  assigned_to: null,
  due_date: null,
  outcome: "",
  created_at: "2026-12-30T08:00:00Z",
  done_by: null,
  done_at: null,
  ...change,
});

/** A yacht with its captain, a deckhand, one open and one finished entry. */
function yacht({ writer = deckhand, ...options } = {}) {
  return fakeDatabase(
    {
      profiles: [
        { id: captain, full_name: "Kaan Demir" },
        { id: deckhand, full_name: "Elif Kaya" },
      ],
      yachts: [{ id: yachtId, owner_id: captain, name: "M/Y Aurora" }],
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
          department: "Deck",
          status: "active",
          crew_profiles: { full_name: "Elif Kaya" },
        },
      ],
      yacht_work_orders: [
        order({ created_by: writer }),
        order({
          id: paint,
          number: 2,
          kind: "work",
          title: "Varnish the rail",
          place: "Aft deck",
          status: "done",
          assigned_to: deckhandProfile,
          created_by: captain,
          done_by: deckhand,
          done_at: "2026-12-29T16:00:00Z",
        }),
      ],
      yacht_record_photos: [
        {
          id: photoId,
          yacht_id: yachtId,
          work_order_id: pump,
          path: `${yachtId}/${photoId}.webp`,
          stage: "before",
          added_by: deckhand,
        },
      ],
      yacht_work_notes: [
        {
          id: "N1",
          work_order_id: pump,
          kind: "person",
          body: "",
          facts: { from: null, to: captainProfile },
          created_by: captain,
          created_at: "2026-12-30T09:00:00Z",
        },
      ],
    },
    {
      onRpc: () => ({ data: { ok: true, number: 3 }, error: null }),
      ...options,
    },
  );
}

/** Asks one of the addresses below the yacht. */
async function ask(method, address, { as, body, query, on = yacht() } = {}) {
  const later = [];
  const [path, params] = {
    list: ["work", {}],
    one: ["work/[workId]", { workId: pump }],
    notes: ["work/[workId]/notes", { workId: pump }],
    photos: ["photos", {}],
    photo: ["photos/[photoId]", { photoId }],
  }[address];
  const response = await loadModule(`app/api/yachts/[id]/${path}/route.ts`, {
    ...signedInMocks(on),
    "next/server": { NextResponse: Response, after: (job) => later.push(job) },
  })[method](memberRequest(method, { userId: as, body, query }), {
    params: Promise.resolve({ id: yachtId, ...params }),
  });
  const { code, ...answer } = await response.json();
  return { status: response.status, code, answer, later, database: on };
}

test("everybody on board sees the same work; for others there is no yacht", async () => {
  for (const [as, isCaptain, me] of [
    [captain, true, { profileId: captainProfile }],
    [deckhand, false, { profileId: deckhandProfile }],
  ]) {
    const { status, answer } = await ask("GET", "list", { as });
    assert.equal(status, 200);
    assert.equal(answer.isCaptain, isCaptain);
    assert.deepEqual(answer.me, me);
    assert.equal(answer.department, isCaptain ? "" : "Deck");
    assert.deepEqual(
      answer.people.map(({ name }) => name),
      ["Kaan Demir", "Elif Kaya"],
    );
    assert.deepEqual(answer.places, ["Engine room", "Aft deck"]);
    assert.deepEqual(
      answer.open.map(({ number, title }) => [number, title]),
      [[1, "Bilge pump is leaking"]],
    );
    assert.equal(answer.finished, 1);
    assert.equal(
      fileBehind(answer.open[0].photo),
      `yacht-records/${yachtId}/${photoId}.webp`,
    );
  }
  for (const address of ["list", "one"]) {
    const { status, code } = await ask("GET", address, { as: stranger });
    assert.deepEqual([status, code], [404, "not_found"], address);
  }
});

test("finished work comes in parts, from where the last part ended", async () => {
  const titles = async (query) => {
    const { status, answer } = await ask("GET", "list", { as: captain, query });
    return status === 200 ? answer.work.map(({ title }) => title) : status;
  };
  assert.deepEqual(await titles("?finished=1"), ["Varnish the rail"]);
  assert.deepEqual(await titles("?finished=1&before=2026-12-29T16:00:00Z"), []);
  assert.equal(await titles("?finished=1&before=yesterday"), 400);
});

test("one entry says who wrote and changed what", async () => {
  const { answer } = await ask("GET", "one", { as: captain });
  const { work } = answer;
  assert.deepEqual(
    [work.details, work.createdBy, work.mayEdit],
    ["Since this morning", "Elif Kaya", true],
  );
  assert.deepEqual(
    work.notes.map(({ kind, to, by }) => [kind, to, by]),
    [["person", "Kaan Demir", "Kaan Demir"]],
  );
  // The deckhand has written it and added the photo.
  const own = await ask("GET", "one", { as: deckhand });
  assert.equal(own.answer.work.mayEdit, true);
  assert.equal(own.answer.work.photos[0].mayDelete, true);

  // Written by somebody else, it is not the crew's to change.
  const other = await ask("GET", "one", {
    as: deckhand,
    on: yacht({ writer: captain }),
  });
  assert.equal(other.answer.work.mayEdit, false);
});

test("a new entry is written down once, with what the database needs", async () => {
  const body = {
    id: newId,
    kind: "work",
    title: "  Order new fenders ",
    place: "Aft deck",
    priority: "high",
    personId: deckhandProfile,
    dueDate: "2027-01-10",
    // Nothing begins finished.
    status: "done",
    outcome: "Made up",
  };
  const { status, answer, database } = await ask("POST", "list", {
    as: deckhand,
    body,
  });
  assert.deepEqual([status, answer], [201, { ok: true, id: newId, number: 3 }]);
  assert.deepEqual(database.rpcs, [
    {
      name: "bluedeck_add_work_order",
      args: {
        p_user_id: deckhand,
        p_yacht_id: yachtId,
        p_id: newId,
        p_work: {
          kind: "work",
          title: "Order new fenders",
          place: "Aft deck",
          priority: "high",
          assigned_to: deckhandProfile,
          due_date: "2027-01-10",
        },
      },
    },
  ]);
  // Whoever has to know is told once the answer is out.
  assert.equal(database.rounds, 1);
});

test("what does not make sense is not written down", async () => {
  for (const [change, code] of [
    [{ title: "  " }, "invalid_title"],
    [{ title: "x".repeat(161) }, "invalid_title"],
    [{ kind: "party" }, "invalid_kind"],
    [{ priority: "asap" }, "invalid_priority"],
    [{ department: "Sails" }, "invalid_department"],
    [{ details: "x".repeat(4001) }, "invalid_details"],
    [{ dueDate: "2027-02-30" }, "invalid_dueDate"],
    [{ personId: "Elif" }, "invalid_personId"],
    [{ id: "1" }, "invalid_request"],
  ]) {
    const {
      status,
      code: answered,
      database,
    } = await ask("POST", "list", {
      as: captain,
      body: { id: newId, kind: "defect", title: "Leak", ...change },
    });
    assert.deepEqual([status, answered], [400, code], JSON.stringify(change));
    assert.deepEqual(database.rpcs, []);
  }
});

test("a change sends only what was changed", async () => {
  const { status, database } = await ask("PATCH", "one", {
    as: deckhand,
    body: { status: "waiting", personId: "", dueDate: null },
  });
  assert.equal(status, 200);
  assert.deepEqual(database.rpcs[0].args, {
    p_user_id: deckhand,
    p_id: pump,
    p_change: { status: "waiting", assigned_to: null, due_date: null },
  });
});

test("why something was refused is said in words", async (t) => {
  quiet(t);
  const refused = async (reason) => {
    const on = yacht({
      onRpc: () => ({ data: { ok: false, reason }, error: null }),
    });
    const { status, code } = await ask("PATCH", "one", {
      as: deckhand,
      body: { title: "Other words" },
      on,
    });
    assert.equal(on.rounds, undefined, "nobody is told");
    return [status, code];
  };
  assert.deepEqual(await refused("not_allowed"), [403, "not_allowed"]);
  assert.deepEqual(await refused("person_left"), [409, "person_left"]);
  assert.deepEqual(await refused("limit"), [409, "limit"]);
  assert.deepEqual(await refused("not_found"), [404, "record_not_found"]);

  const broken = await ask("PATCH", "one", {
    as: deckhand,
    body: { title: "Other words" },
    on: yacht({ onRpc: () => ({ data: null, error: { code: "XX000" } }) }),
  });
  assert.equal(broken.status, 500);
});

test("a note has words, and is written once", async () => {
  const { status, database } = await ask("POST", "notes", {
    as: deckhand,
    body: { id: newId, text: " Part is ordered. " },
  });
  assert.equal(status, 201);
  assert.deepEqual(database.rpcs[0], {
    name: "bluedeck_write_work_note",
    args: {
      p_user_id: deckhand,
      p_id: pump,
      p_note_id: newId,
      p_text: "Part is ordered.",
    },
  });
  for (const body of [
    { id: newId, text: " " },
    { id: newId, text: "x".repeat(2001) },
    { id: "1", text: "Yes" },
  ]) {
    const { status } = await ask("POST", "notes", { as: deckhand, body });
    assert.equal(status, 400);
  }
});

test("with an entry its photos leave the storage", async () => {
  const { status, later, database } = await ask("DELETE", "one", {
    as: captain,
  });
  assert.equal(status, 200);
  assert.deepEqual(database.rpcs[0].args, { p_user_id: captain, p_id: pump });
  assert.equal(later.length, 1, "the files are removed after the answer");
});

/** A photo the way the page sends it. */
async function photoForm(change = {}) {
  const form = new FormData();
  const file = await picture(40, 30).jpeg().toBuffer();
  for (const [name, value] of Object.entries({
    id: newId,
    kind: "work",
    recordId: pump,
    stage: "after",
    photo: new File([file], "pump.jpg", { type: "image/jpeg" }),
    ...change,
  })) {
    if (value !== null) form.set(name, value);
  }
  return form;
}

test("a photo is stored with the yacht and shown where it belongs", async () => {
  const { status, database } = await ask("POST", "photos", {
    as: deckhand,
    body: await photoForm(),
  });
  assert.equal(status, 201);
  const [{ file, options }] = database.uploads;
  assert.equal(file, `yacht-records/${yachtId}/${newId}.webp`);
  assert.deepEqual(
    [options.contentType, options.upsert],
    ["image/webp", false],
  );
  assert.deepEqual(database.rpcs[0].args, {
    p_user_id: deckhand,
    p_yacht_id: yachtId,
    p_id: newId,
    p_kind: "work",
    p_record_id: pump,
    p_stage: "after",
  });
  for (const change of [
    { id: "1" },
    { recordId: null },
    { photo: "no file" },
    { photo: new File(["text"], "a.jpg", { type: "image/jpeg" }) },
  ]) {
    const { status, database } = await ask("POST", "photos", {
      as: deckhand,
      body: await photoForm(change),
    });
    assert.ok(status >= 400 && status < 500, JSON.stringify(change));
    assert.deepEqual([database.uploads, database.rpcs], [[], []]);
  }
});

test("a photo that belongs nowhere is taken away again", async (t) => {
  quiet(t);
  const gone = () => ({ data: { ok: false, reason: "limit" }, error: null });
  const { status, code, database } = await ask("POST", "photos", {
    as: deckhand,
    body: await photoForm(),
    on: yacht({ onRpc: gone }),
  });
  assert.deepEqual([status, code], [409, "limit"]);
  assert.deepEqual(database.removedFiles, [
    `yacht-records/${yachtId}/${newId}.webp`,
  ]);

  // The file of an earlier attempt is not this attempt's to remove.
  const on = yacht({ onRpc: gone });
  const { from } = on.storage;
  on.storage.from = (bucket) => ({
    ...from(bucket),
    upload: async () => ({
      data: null,
      error: { statusCode: "409", message: "The resource already exists" },
    }),
  });
  const again = await ask("POST", "photos", {
    as: deckhand,
    body: await photoForm(),
    on,
  });
  assert.equal(again.status, 409);
  assert.deepEqual(on.removedFiles, []);
});

test("only the captain or whoever added a photo deletes it", async () => {
  const { status, later } = await ask("DELETE", "photo", { as: deckhand });
  assert.deepEqual([status, later.length], [200, 1]);
  const answer = async (reason) => {
    const { status, code } = await ask("DELETE", "photo", {
      as: deckhand,
      on: yacht({
        onRpc: () => ({ data: { ok: false, reason }, error: null }),
      }),
    });
    return [status, code];
  };
  assert.deepEqual(await answer("not_allowed"), [403, "not_allowed"]);
  assert.deepEqual(await answer("not_found"), [404, "photo_not_found"]);
});

test("what needs attention first stands first", () => {
  const today = "2026-12-31";
  const work = (number, change) => ({
    number,
    priority: "normal",
    status: "open",
    dueDate: null,
    ...change,
  });
  const sorted = sortWork(
    [
      work(1),
      work(2, { dueDate: "2027-01-05" }),
      work(3, { priority: "high" }),
      work(4, { dueDate: "2026-12-30" }),
      work(5, { priority: "urgent" }),
      work(6, { dueDate: "2027-01-02" }),
      work(7),
    ],
    today,
  );
  assert.deepEqual(
    sorted.map(({ number }) => number),
    [5, 4, 3, 6, 2, 7, 1],
  );

  assert.equal(isWorkLate(work(1, { dueDate: "2026-12-30" }), today), true);
  assert.equal(isWorkLate(work(1, { dueDate: today }), today), false);
  assert.equal(
    isWorkLate(work(1, { dueDate: "2026-12-30", status: "done" }), today),
    false,
  );
});

test("a place is the same place in both languages", () => {
  assert.equal(placeFrom("makine dairesi"), "Engine room");
  assert.equal(placeFrom(" ENGINE ROOM "), "Engine room");
  assert.equal(placeLabel("Engine room", "tr"), "Makine dairesi");
  // Whatever only this yacht has stays the way it was written.
  assert.equal(placeFrom(" Şarap dolabı "), "Şarap dolabı");
  assert.equal(placeLabel("Şarap dolabı", "en"), "Şarap dolabı");

  const ideas = placeIdeas("güv", ["Güvertedeki dolap", "Aft deck"], "tr");
  assert.deepEqual(ideas.slice(0, 2), ["Güvertedeki dolap", "Kıç güverte"]);
  assert.equal(new Set(ideas).size, ideas.length);
  // What is written already needs no suggestion.
  assert.ok(!placeIdeas("Makine dairesi", [], "tr").includes("Makine dairesi"));
});
