import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const profileId = "40000000-0000-4000-8000-000000000001";
const file = (name = "ENG1 Şahin.pdf") =>
  new File(["x"], name, { type: "application/pdf" });

/** An open form: what it stores and removes, and a way to close it. */
function openForm({ uploadError = null } = {}) {
  const stored = [];
  const removed = [];
  const cleanups = [];
  const react = {
    useRef: (current) => ({ current }),
    useEffect: (run) => cleanups.push(run()),
  };
  const client = {
    auth: {},
    storage: {
      from: (bucket) => ({
        upload: async (path, _file, options) => {
          stored.push({ bucket, path, options });
          return { error: uploadError && { message: uploadError } };
        },
        remove: async (paths) => removed.push(...paths),
      }),
    },
  };
  const mocks = { react, "app/lib/supabase.ts": { supabase: client } };
  // The form and this test must share one kind of error.
  const memberApi = loadModule("app/lib/memberApi.ts", {
    "app/lib/supabase.ts": { supabase: client },
  });
  mocks["app/lib/memberApi.ts"] = memberApi;
  return {
    stored,
    removed,
    close: () => cleanups.forEach((cleanup) => cleanup()),
    files: loadModule("app/lib/storedFiles.ts", mocks).useStoredFiles,
    documents: loadModule("app/lib/documentUpload.ts", mocks).useDocumentFile,
    answer: (status) => new memberApi.MemberApiError("No.", status, ""),
  };
}

test("a new attempt uses the file that is stored already", async () => {
  const form = openForm();
  const files = form.files("documents");
  const chosen = file();
  assert.equal(await files.store(chosen, "yacht/a.pdf"), "yacht/a.pdf");
  assert.equal(await files.store(chosen, "yacht/b.pdf"), "yacht/a.pdf");
  assert.equal(form.stored.length, 1);
  assert.equal(form.stored[0].options.upsert, false);
});

test("closing a form removes only what certainly belongs to no record", async () => {
  const outcomes = {
    "not sent": { send: null, removed: true },
    refused: { send: 409, removed: true },
    "no answer": { send: 0, removed: false },
    "server failed": { send: 500, removed: false },
    saved: { send: "ok", removed: false },
  };
  for (const [name, outcome] of Object.entries(outcomes)) {
    const form = openForm();
    const files = form.files("documents");
    const place = await files.store(file(), "yacht/a.pdf");
    if (outcome.send === "ok") {
      assert.equal(await files.send([place], async () => "saved"), "saved");
    } else if (outcome.send !== null) {
      await assert.rejects(
        files.send([place], async () => {
          throw form.answer(outcome.send);
        }),
      );
    }
    form.close();
    assert.equal(form.removed.length === 1, outcome.removed, name);
  }
});

test("a full store is told apart from a failed upload", async () => {
  for (const [message, full] of [
    ["The crew-documents storage object limit has been reached.", true],
    ["The task-photos storage byte limit has been reached.", true],
    ["Failed to fetch", false],
  ]) {
    const form = openForm({ uploadError: message });
    const files = form.files("documents");
    const error = await files
      .store(file(), "a.pdf")
      .catch((failure) => failure);
    assert.equal(error.name, "FileUploadError");
    assert.equal(error.full, full, message);
    form.close();
    assert.deepEqual(form.removed, [], "nothing was stored");
  }
});

test("a document is sent with the place of its file in the owner's folder", async () => {
  const form = openForm();
  const save = form.documents("crew", profileId);
  const path = await save(file(), async (place) => place);
  assert.match(path, new RegExp(`^${profileId}/document-\\d+.*\\.pdf$`));
  assert.equal(form.stored[0].bucket, "crew-documents");
  assert.equal(form.stored[0].options.contentType, "application/pdf");
  assert.equal(await save(null, async (place) => place), "");
  assert.equal(form.stored.length, 1, "without a new file nothing is stored");
});

test("files leave every place the database clears", () => {
  const rules = globSync("supabase/migrations/*.sql")
    .sort()
    .flatMap((file) => [
      ...readFileSync(file, "utf8").matchAll(
        /add constraint bluedeck_storage_deletion_queue_bucket_check\s+check \(\s*bucket_id in \(([^)]*)\)/g,
      ),
    ]);
  const places = [...rules.at(-1)[1].matchAll(/'([^']+)'/g)].map(
    ([, place]) => place,
  );
  const { emptiedBuckets } = loadModule("app/lib/storageDeletionServer.ts");
  assert.deepEqual([...emptiedBuckets].sort(), places.sort());
});
