import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const { crewLog } = loadModule("app/lib/crewLog.ts");
const { saveCrewTaskProof } = loadModule("app/lib/crewTaskProof.ts");

test("the crew log lists every stay and checklist, newest first", () => {
  const entries = crewLog(
    {
      yachts: [
        {
          yachtId: "a",
          name: "M/Y Aurora",
          position: "Deckhand",
          since: "2026-12-10",
        },
      ],
      pastYachts: [
        {
          yachtId: "b",
          name: "S/Y Boreas",
          position: "",
          since: "2026-05-01",
          until: "2026-10-31",
        },
        {
          yachtId: "c",
          name: "M/Y Without Dates",
          position: "",
          since: null,
          until: null,
        },
      ],
      checklists: [
        {
          id: "1",
          title: "Deck wash",
          yachtName: "M/Y Aurora",
          createdAt: "2026-12-11T08:00:00Z",
          completedAt: null,
        },
        {
          id: "2",
          title: "Tender check",
          yachtName: "M/Y Aurora",
          createdAt: "2026-12-12T08:00:00Z",
          completedAt: "2026-12-12T16:30:00Z",
        },
      ],
    },
    "en",
  );
  assert.deepEqual(
    entries.map((entry) => [entry.title, entry.detail]),
    [
      ["Checklist completed", "Tender check · M/Y Aurora"],
      ["Checklist received", "Tender check · M/Y Aurora"],
      ["Checklist received", "Deck wash · M/Y Aurora"],
      ["Joined the yacht", "M/Y Aurora · Deckhand"],
      ["Left the yacht", "S/Y Boreas"],
      ["Joined the yacht", "S/Y Boreas"],
    ],
  );
  assert.equal(new Set(entries.map((entry) => entry.id)).size, entries.length);
});

/** Records what happens to the photos while a proof is saved. */
function proofClient({
  uploadError = null,
  answer = { data: { id: "task" }, error: null, status: 200 },
} = {}) {
  const actions = [];
  let note = null;
  const builder = {
    update: (values) => ((note = values.note), builder),
    eq: () => builder,
    select: () => builder,
    maybeSingle: async () => answer,
  };
  return {
    actions,
    get note() {
      return note && JSON.parse(note);
    },
    from: () => builder,
    storage: {
      from: () => ({
        upload: async (path) => {
          actions.push(["upload", path]);
          return { error: uploadError };
        },
        remove: async (paths) => {
          actions.push(["remove", ...paths]);
          return { error: null };
        },
      }),
    },
  };
}
const photo = new File(["x"], "Kanıt.jpg", { type: "image/jpeg" });

test("a new proof photo replaces the older one and keeps the captain's photo", async () => {
  const client = proofClient();
  const path = await saveCrewTaskProof(
    client,
    "yacht",
    {
      id: "task",
      beforePhotoPath: "yacht/before.jpg",
      afterPhotoPath: "yacht/old.jpg",
    },
    photo,
  );
  assert.match(path, /^yacht\/task\/after-\d+-kanit\.jpg$/);
  assert.deepEqual(client.note, {
    before_photo_url: "yacht/before.jpg",
    after_photo_url: path,
  });
  assert.deepEqual(client.actions, [
    ["upload", path],
    ["remove", "yacht/old.jpg"],
  ]);
});

test("a proof photo does not stay behind when the task cannot be changed", async () => {
  const task = {
    id: "task",
    beforePhotoPath: "",
    afterPhotoPath: "yacht/old.jpg",
  };
  for (const answer of [
    { data: null, error: null, status: 200 },
    { data: null, error: { code: "42501" }, status: 403 },
  ]) {
    const refused = proofClient({ answer });
    await assert.rejects(saveCrewTaskProof(refused, "yacht", task, photo));
    assert.equal(refused.actions[1][0], "remove");
    assert.equal(refused.actions[1][1], refused.actions[0][1]);
    assert.equal(refused.actions.length, 2, "the older photo stays");
  }

  const offline = proofClient({ uploadError: new Error("offline") });
  await assert.rejects(saveCrewTaskProof(offline, "yacht", task, photo));
  assert.equal(offline.actions.length, 1);
});

test("without an answer both proof photos stay, because the task may show either", async () => {
  const task = {
    id: "task",
    beforePhotoPath: "",
    afterPhotoPath: "yacht/old.jpg",
  };
  for (const answer of [
    { data: null, error: { code: "", message: "fetch failed" }, status: 0 },
    { data: null, error: { code: "08006" }, status: 503 },
    { data: null, error: { code: "PGRST002" }, status: 503 },
  ]) {
    const client = proofClient({ answer });
    await assert.rejects(saveCrewTaskProof(client, "yacht", task, photo));
    assert.deepEqual(
      client.actions.map(([action]) => action),
      ["upload"],
    );
  }
});
