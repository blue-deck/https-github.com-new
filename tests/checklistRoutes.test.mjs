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
const crew = "10000000-0000-4000-8000-000000000003";
const yachtId = "20000000-0000-4000-8000-000000000001";
const otherYachtId = "20000000-0000-4000-8000-000000000002";
const formerYachtId = "20000000-0000-4000-8000-000000000003";
const profileId = "40000000-0000-4000-8000-000000000001";
const otherProfileId = "40000000-0000-4000-8000-000000000002";
const id = (kind, number) =>
  `${kind}0000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const list = (number) => id("6", number);
const daysAgo = (days) =>
  new Date(Date.now() - days * 86_400_000).toISOString();
const quiet = (t) => t.mock.method(console, "error", () => {});
const context = { params: Promise.resolve({ id: yachtId }) };

function checklist(number, values = {}) {
  return {
    id: list(number),
    yacht_id: yachtId,
    title: `List ${number}`,
    department: "Deck",
    checklist_type: "Deck Operations",
    assigned_to: profileId,
    status: "open",
    created_at: daysAgo(3),
    completed_at: null,
    due_date: null,
    items: { frequency: "one-time" },
    recurrence_enabled: false,
    recurring_from: null,
    recurrence_period: null,
    yacht_checklist_items: [
      {
        id: id("7", number),
        task_text: "Rinse the deck",
        completed: false,
        completed_at: null,
        completed_by: null,
        created_at: daysAgo(3),
        note: JSON.stringify({
          before_photo_url: `${yachtId}/${number}/before.jpg`,
        }),
      },
    ],
    ...values,
  };
}
const done = (days) => ({ status: "completed", completed_at: daysAgo(days) });

function scene(checklists, options) {
  return fakeDatabase(
    {
      yachts: [
        { id: yachtId, owner_id: captain, name: "M/Y Aurora" },
        { id: otherYachtId, owner_id: id("1", 9), name: "S/Y Boreas" },
      ],
      profiles: [{ id: captain, full_name: "Kaan Demir" }],
      crew_profiles: [
        {
          id: profileId,
          user_id: crew,
          full_name: "Ada Deniz",
          public_crew_id: "BDTEST01",
        },
      ],
      yacht_crew_memberships: [
        {
          id: id("3", 1),
          yacht_id: yachtId,
          crew_profile_id: profileId,
          status: "active",
        },
        {
          id: id("3", 2),
          yacht_id: formerYachtId,
          crew_profile_id: profileId,
          status: "inactive",
        },
      ],
      yacht_checklists: checklists,
      yacht_checklist_items: checklists.flatMap((row) =>
        row.yacht_checklist_items.map((task) => ({
          ...task,
          checklist_id: row.id,
        })),
      ),
    },
    options,
  );
}

const route = (path, database, after = () => {}) =>
  loadModule(path, {
    ...signedInMocks(database),
    "next/server": { NextResponse: Response, after },
  });

async function ask(database, query = "") {
  const { GET } = route("app/api/yachts/[id]/checklists/route.ts", database);
  const response = await GET(
    memberRequest("GET", { userId: captain, query }),
    context,
  );
  return { status: response.status, ...(await response.json()) };
}
const ids = (rows) => rows.map((row) => row.id).sort();

test("the captain's page gets the open lists and only counts the finished ones", async () => {
  const database = scene(
    [
      checklist(1),
      checklist(2, done(2)),
      checklist(3, {
        ...done(5),
        recurrence_enabled: true,
        items: { frequency: "daily" },
      }),
      checklist(4, {
        recurring_from: list(3),
        recurrence_period: "2026-12-27",
        items: { frequency: "daily" },
      }),
      checklist(5, done(300)),
      checklist(6, { yacht_id: otherYachtId }),
      checklist(7, { status: null }),
    ],
    { onRpc: () => ({ data: [list(4)], error: null }) },
  );
  const answer = await ask(database);
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.yacht, { id: yachtId, name: "M/Y Aurora" });
  assert.deepEqual(ids(answer.open), [list(1), list(4), list(7)]);
  assert.equal(answer.finished, 2, "six months of finished work");
  assert.deepEqual(database.rpcs, [
    {
      name: "bluedeck_newest_repeating_checklists",
      args: { p_yacht_id: yachtId },
    },
  ]);
  assert.deepEqual(ids(answer.repeating), [list(4)]);
  assert.equal(answer.repeating[0].repeating, true, "its series keeps running");
  assert.equal(answer.repeating[0].seriesId, list(3));
  assert.equal(answer.open.find((row) => row.id === list(1)).repeating, false);
  assert.equal(answer.open[0].senderName, "Kaan Demir");
  assert.equal(answer.open[0].assigneeName, "Ada Deniz");
  assert.equal(
    answer.open[0].tasks[0].beforePhoto,
    "",
    "a list needs no photo links",
  );
});

test("finished lists come without their tasks, and a few complete ones on request", async (t) => {
  quiet(t);
  const rows = [
    checklist(1),
    checklist(2, done(2)),
    checklist(5, done(300)),
    checklist(6, { ...done(1), yacht_id: otherYachtId }),
  ];
  const finished = await ask(scene(rows), "?finished=1");
  assert.deepEqual(ids(finished.checklists), [list(2)]);
  assert.deepEqual(Object.keys(finished.checklists[0]).sort(), [
    "assigneeName",
    "completedAt",
    "createdAt",
    "id",
    "title",
    "yachtId",
    "yachtName",
  ]);

  const chosen = [1, 2, 5, 6].map(list).join(",");
  const complete = await ask(scene(rows), `?ids=${chosen.toUpperCase()}`);
  assert.deepEqual(ids(complete.checklists), [list(1), list(2)]);
  assert.equal(
    fileBehind(complete.checklists[0].tasks[0].beforePhoto),
    `task-photos/${yachtId}/1/before.jpg`,
  );

  const eleven = Array.from({ length: 11 }, (_, index) => list(index)).join(
    ",",
  );
  for (const wrong of [
    "?ids=",
    "?ids=1",
    `?ids=${list(1)},`,
    `?ids=${eleven}`,
  ]) {
    assert.equal((await ask(scene(rows), wrong)).status, 400, wrong);
  }
});

test("the crew see their own finished lists on yachts where they are on board", async () => {
  const rows = [
    checklist(1),
    checklist(2, done(2)),
    checklist(3, { ...done(2), assigned_to: otherProfileId }),
    checklist(4, { ...done(2), yacht_id: formerYachtId }),
  ];
  const own = async (userId, query = "") => {
    const { GET } = route("app/api/crew/checklists/route.ts", scene(rows));
    const response = await GET(memberRequest("GET", { userId, query }));
    return (await response.json()).checklists;
  };
  assert.deepEqual(ids(await own(crew)), [list(2)]);
  assert.deepEqual(ids(await own(crew, `?ids=${[1, 2, 3, 4].map(list)}`)), [
    list(1),
    list(2),
  ]);
  assert.deepEqual(
    await own(id("1", 8)),
    [],
    "an account without a crew profile",
  );
});

test("a checklist that is sent twice is saved once", async (t) => {
  quiet(t);
  const task = { id: id("7", 1), text: "Rinse the deck", beforePhotoPath: "" };
  const draft = {
    category: "deck",
    title: "List 1",
    assigneeId: profileId,
    dueDate: null,
    frequency: "one-time",
    timeZone: "Europe/Istanbul",
    note: "",
    tasks: [task],
  };
  let sent;
  const send = async (change, error, checklists = [checklist(1)]) => {
    const database = scene(checklists, {
      onRpc: (_, args) => {
        sent = args;
        return error ? { data: null, error } : { data: list(9), error: null };
      },
    });
    const { POST } = route("app/api/yachts/[id]/checklists/route.ts", database);
    const response = await POST(
      memberRequest("POST", { userId: captain, body: { ...draft, ...change } }),
      context,
    );
    const { checklistId, code } = await response.json();
    return [response.status, checklistId || code];
  };
  const known = { code: "23505", message: "duplicate key" };
  const full = {
    code: "54000",
    message: "A yacht can have at most 250 open checklists.",
  };
  const stored = {
    code: "54000",
    message: "A yacht can retain at most 5000 checklist records.",
  };

  assert.deepEqual(await send({}, null), [201, list(9)]);
  assert.equal(sent.p_actor_user_id, captain, "the database asks who sends it");
  assert.equal(sent.p_checklist.yacht_id, yachtId);
  assert.deepEqual(sent.p_tasks, [
    { id: task.id, text: task.text, before_photo: "" },
  ]);
  assert.deepEqual(await send({}, known), [200, list(1)]);
  assert.deepEqual(
    await send({}, full),
    [200, list(1)],
    "the first attempt filled the last place",
  );
  assert.deepEqual(await send({ title: "Other name" }, known), [
    409,
    "already_sent",
  ]);
  assert.deepEqual(
    await send(
      { tasks: [task, { ...task, id: id("7", 2), text: "Dry the deck" }] },
      known,
    ),
    [409, "already_sent"],
  );
  assert.deepEqual(await send({}, full, []), [409, "open_limit"]);
  assert.deepEqual(await send({}, stored, []), [409, "storage_limit"]);
  assert.deepEqual(
    await send({ frequency: "daily", dueDate: "2026-12-27" }, known, []),
    [409, "already_repeating"],
  );
  assert.deepEqual(await send({ assigneeId: otherProfileId }, null), [
    409,
    "assignee_left",
  ]);
});

/** What a crew member does with a list, and what the database is asked. */
async function work(path, params, body, { userId = crew, answer } = {}) {
  const database = scene([checklist(1)], {
    onRpc: (name) =>
      name === "bluedeck_claim_storage_deletions"
        ? { data: [], error: null }
        : answer || { data: { ok: true }, error: null },
  });
  // What follows once the answer is out.
  const later = [];
  const { PATCH } = route(path, database, (work) => later.push(work));
  const response = await PATCH(memberRequest("PATCH", { userId, body }), {
    params: Promise.resolve(params),
  });
  for (const run of later) await run();
  return {
    status: response.status,
    ...(await response.json()),
    asked: database.rpcs,
    told: database.rounds || 0,
  };
}
const refused = (reason) => ({ data: { ok: false, reason }, error: null });
const listPath = "app/api/crew/checklists/[checklistId]/route.ts";
const taskPath =
  "app/api/crew/checklists/[checklistId]/tasks/[taskId]/route.ts";
const place = { checklistId: list(1), taskId: id("7", 1) };

test("a crew member ticks a task and shows how it looks now", async () => {
  const doneAt = "2026-12-28T09:00:00+00:00";
  const ticked = await work(
    taskPath,
    { checklistId: ` ${list(1).toUpperCase()} `, taskId: place.taskId },
    { completed: true },
    { answer: { data: { ok: true, completedAt: doneAt }, error: null } },
  );
  assert.equal(ticked.status, 200);
  assert.equal(ticked.completedAt, doneAt, "the time is the database's own");
  assert.deepEqual(ticked.asked, [
    {
      name: "bluedeck_tick_checklist_task",
      args: {
        p_actor_user_id: crew,
        p_checklist_id: list(1),
        p_task_id: place.taskId,
        p_completed: true,
      },
    },
  ]);

  const photoPath = `${yachtId}/${place.taskId}/after-1.webp`;
  const shown = await work(taskPath, place, { photoPath });
  assert.equal(shown.status, 200);
  assert.equal(shown.asked[0].name, "bluedeck_set_checklist_task_photo");
  assert.equal(shown.asked[0].args.p_photo_path, photoPath);
  assert.equal(shown.asked[0].args.p_actor_user_id, crew);
  assert.equal(
    shown.asked[1].name,
    "bluedeck_claim_storage_deletions",
    "the photo it replaces goes at once",
  );
});

test("a finished list goes back to its captain, who hears about it", async () => {
  const finished = await work(listPath, place, { action: "complete" });
  assert.equal(finished.status, 200);
  assert.deepEqual(finished.asked, [
    {
      name: "bluedeck_finish_checklist",
      args: { p_actor_user_id: crew, p_checklist_id: list(1) },
    },
  ]);
  assert.equal(finished.told, 1);
});

test("what cannot be done with a list is said, and nothing else happens", async (t) => {
  quiet(t);
  for (const [path, body, reason, status, code] of [
    [taskPath, { completed: true }, "not_open", 409, "not_open"],
    [taskPath, { completed: true }, "not_found", 404, "checklist_not_found"],
    [taskPath, { photoPath: "x" }, "file_missing", 409, "file_missing"],
    [taskPath, { photoPath: "x" }, "too_late", 409, "too_late"],
    [listPath, { action: "complete" }, "tasks_left", 409, "tasks_left"],
    [listPath, { action: "complete" }, "not_found", 404, "checklist_not_found"],
  ]) {
    const answer = await work(path, place, body, { answer: refused(reason) });
    assert.deepEqual([answer.status, answer.code], [status, code], reason);
    assert.equal(answer.asked.length, 1);
    assert.equal(answer.told, 0);
  }
  const broken = await work(
    taskPath,
    place,
    { completed: true },
    { answer: { data: null, error: { code: "XX000" } } },
  );
  assert.equal(broken.status, 500);

  for (const [path, params, body, status] of [
    [taskPath, place, {}, 400],
    [taskPath, place, { completed: "yes" }, 400],
    [taskPath, place, { completed: true, photoPath: "x" }, 400],
    [taskPath, place, { photoPath: null }, 400],
    [listPath, place, { action: "delete" }, 400],
    [listPath, { checklistId: "1" }, { action: "complete" }, 404],
    [taskPath, { ...place, taskId: "1" }, { completed: true }, 404],
  ]) {
    const answer = await work(path, params, body);
    assert.equal(answer.status, status, JSON.stringify(body));
    assert.deepEqual(answer.asked, []);
  }
  for (const path of [taskPath, listPath]) {
    const stranger = await work(path, place, {}, { userId: "" });
    assert.deepEqual([stranger.status, stranger.asked], [401, []]);
  }
});
