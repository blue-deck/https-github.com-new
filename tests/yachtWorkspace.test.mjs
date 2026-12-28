import assert from "node:assert/strict";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";
import { fileBehind, picture } from "./helpers/photos.mjs";

const shared = loadModule("app/lib/yachtWorkspace.ts");
const requests = loadModule("app/lib/yachtWorkspaceRequest.ts");

const userId = "11111111-1111-4111-8111-111111111111";
const yachtId = "22222222-2222-4222-8222-222222222222";
const photoId = "33333333-3333-4333-8333-333333333333";
const ownPath = `${userId}/${yachtId}/${photoId}.webp`;
const details = {
  name: "Aurora",
  yachtType: "motor_yacht",
  model: "Sirena 88",
  crewSize: "8",
  flag: "GB",
};
const photo = new File([await picture(32, 24).jpeg().toBuffer()], "boat.jpg", {
  type: "image/jpeg",
});
const quiet = (t) => t.mock.method(console, "error", () => {});

function yachtForm(fields = details, file = null) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  if (file) form.set("photo", file);
  return form;
}
const yacht = (change) => ({
  id: yachtId,
  owner_id: userId,
  name: "Old yacht",
  model: null,
  flag: "GB",
  yacht_type: null,
  crew_size: null,
  photo_path: ownPath,
  created_at: "2026-12-01T00:00:00Z",
  ...change,
});

function scene(yachts = [], { role = "captain", ...options } = {}) {
  return fakeDatabase(
    {
      yachts,
      marketplace_entitlements: [
        {
          user_id: userId,
          account_role: role,
          plan_code: "free",
          entitlement_source: "self_service",
          posting_status: "enabled",
        },
      ],
    },
    options,
  );
}

async function ask(method, database, { id, body, as = userId } = {}) {
  const path = `app/api/yachts/${id ? "[id]/" : ""}route.ts`;
  const response = await loadModule(path, {
    ...signedInMocks(database),
    "next/server": { NextResponse: Response, after: () => {} },
  })[method](memberRequest(method, { userId: as, body }), {
    params: Promise.resolve({ id }),
  });
  return { response, status: response.status, ...(await response.json()) };
}
const stored = (database) => database.uploads.map(({ file }) => file);

test("the details of a yacht use the types and countries of the job posts", () => {
  const read = (change, flag) =>
    shared.parseYachtWorkspaceDetails({ ...details, ...change }, flag);
  assert.deepEqual(read({ name: " Aurora ", flag: "gb" }).value, {
    ...details,
    crewSize: 8,
  });
  for (const [field, value] of [
    ["yachtType", "submarine"],
    ["flag", "Not a country"],
    ["crewSize", "1.5"],
    ["crewSize", "-1"],
    ["crewSize", "1000"],
    ["crewSize", "8e1"],
    ["crewSize", ""],
    ["name", " "],
    ["model", "x".repeat(121)],
  ]) {
    assert.equal(read({ [field]: value }).ok, false, field);
  }
  assert.equal(read({ crewSize: "0" }).ok, true);
  assert.equal(
    read({ name: "x".repeat(120), model: "x".repeat(120) }).ok,
    true,
  );
  // A flag that was typed in earlier can stay, but not be made up.
  assert.equal(read({ flag: "British" }, "British").ok, true);
  assert.equal(read({ flag: "Another" }, "British").ok, false);
  assert.equal(read({ flag: "British" }, " British ").value.flag, " British ");
});

test("a photo belongs to one yacht of one owner", () => {
  const belongs = (path) => shared.isYachtPhotoPath(path, userId, yachtId);
  assert.equal(belongs(ownPath), true);
  for (const path of [
    ownPath.replace(userId, photoId),
    ownPath.replace(yachtId, photoId),
    `${ownPath}/../image.jpg`,
    "https://example.test/photo.jpg",
    null,
  ]) {
    assert.equal(belongs(path), false, String(path));
  }
});

test("a form with other, double or misused fields is not read", async () => {
  const read = (form) =>
    requests.readYachtWorkspaceForm(
      new Request("https://example.test", { method: "POST", body: form }),
    );
  assert.equal((await read(yachtForm())).get("crewSize"), "8");
  for (const change of [
    (form) => form.append("name", "Second yacht"),
    (form) => form.set("owner_id", photoId),
    (form) => form.set("name", photo),
  ]) {
    const form = yachtForm();
    change(form);
    await assert.rejects(
      read(form),
      (error) => error.status === 400 && error.code === "invalid_form",
    );
  }
});

test("a form that is too large is refused, whatever it says about its size", async () => {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(requests.maximumYachtRequestBytes));
      controller.enqueue(new Uint8Array(1));
      controller.close();
    },
  });
  const request = new Request("https://example.test", {
    method: "POST",
    duplex: "half",
    body,
    headers: {
      "content-type": "multipart/form-data; boundary=x",
      "content-length": "1",
    },
  });
  await assert.rejects(
    requests.readYachtWorkspaceForm(request),
    (error) => error.status === 413,
  );
});

test("only real pictures are taken, and they are written anew", async () => {
  const sharp = (await import("sharp")).default;
  const { readPhotoFile } = loadModule("app/lib/photoFileServer.ts");
  const { photoFileLimit } = loadModule("app/lib/photoFiles.ts");
  const read = (content, name, type) =>
    readPhotoFile(new File([content], name, { type }));
  const taken = await readPhotoFile(photo);
  assert.equal((await sharp(taken.picture).metadata()).format, "webp");
  const forged = Uint8Array.from([0xff, 0xd8, 0xff, ...Array(40).fill(0)]);
  for (const content of [forged, "<svg>unsafe</svg>"]) {
    const { code } = await read(content, "fake.jpg", "image/jpeg");
    assert.equal(code, "invalid_photo_data");
  }
  const large = new Uint8Array(photoFileLimit + 1);
  assert.equal((await read(large, "large.jpg", "image/jpeg")).status, 413);
  assert.equal((await read("<svg/>", "boat.svg", "image/svg+xml")).status, 415);
});

test("an account sees its own yachts, and photos that belong to them", async () => {
  const database = scene([
    yacht({ yacht_type: "motor_yacht", crew_size: 8 }),
    // This photo belongs to another yacht.
    yacht({ id: photoId }),
    yacht({ id: "44444444-4444-4444-8444-444444444444", owner_id: photoId }),
  ]);
  const answer = await ask("GET", database);
  assert.equal(answer.status, 200);
  assert.deepEqual(
    answer.yachts.map((one) => one.id),
    [yachtId, photoId],
  );
  assert.equal(
    fileBehind(answer.yachts[0].photoUrl),
    `yacht-photos/${ownPath}`,
  );
  assert.equal(answer.yachts[1].photoUrl, null);
  const { headers } = answer.response;
  assert.match(headers.get("cache-control"), /private, no-store/);
  assert.match(headers.get("vary"), /Authorization/);
  assert.equal(headers.get("x-content-type-options"), "nosniff");
});

test("nothing happens without a sign-in or on somebody else's yacht", async () => {
  const other = yacht({ owner_id: photoId });
  for (const [method, given, status] of [
    ["GET", { as: "" }, 401],
    ["POST", { as: "" }, 401],
    ["PATCH", { as: "", id: yachtId }, 401],
    ["PATCH", { id: yachtId }, 403],
    ["PATCH", { id: photoId }, 404],
    ["PATCH", { id: "x" }, 404],
  ]) {
    const database = scene([other]);
    const body = method === "GET" ? null : yachtForm(details, photo);
    const answer = await ask(method, database, { ...given, body });
    assert.equal(answer.status, status, `${method} ${JSON.stringify(given)}`);
    assert.deepEqual([database.writes, stored(database)], [[], []]);
  }
});

test("a new yacht belongs to its captain and keeps its photo", async () => {
  const database = scene();
  const body = yachtForm(details, photo);
  const answer = await ask("POST", database, { body });
  assert.equal(answer.status, 201);
  const [{ kind, rows }] = database.writes;
  const [row] = rows;
  assert.equal(kind, "insert");
  assert.equal(row.owner_id, userId);
  assert.deepEqual(stored(database), [`yacht-photos/${row.photo_path}`]);
  assert.ok(row.photo_path.startsWith(`${userId}/${row.id}/`));
  assert.equal(answer.yacht.id, row.id);
  assert.equal(answer.yacht.name, "Aurora");
  assert.equal(answer.yacht.crewSize, 8);
  assert.equal(
    fileBehind(answer.yacht.photoUrl),
    `yacht-photos/${row.photo_path}`,
  );
  assert.deepEqual(database.removedFiles, []);
});

test("a yacht that is not saved leaves no photo behind", async (t) => {
  quiet(t);
  for (const [code, status, reason] of [
    ["54000", 409, "yacht_limit"],
    ["BD010", 400, "refused_words"],
    ["XX000", 503, "unavailable"],
  ]) {
    const database = scene([], { fail: { yachts: code } });
    const body = yachtForm(details, photo);
    const answer = await ask("POST", database, { body });
    assert.deepEqual([answer.status, answer.code], [status, reason]);
    assert.equal(stored(database).length, 1);
    assert.deepEqual(database.removedFiles, stored(database));
  }
});

test("a photo goes only once a newer one is saved", async (t) => {
  quiet(t);
  const change = (options, body = yachtForm(details, photo), row = yacht()) => {
    const database = scene([row], options);
    return ask("PATCH", database, { id: yachtId, body }).then((answer) => ({
      ...answer,
      database,
    }));
  };
  const failed = await change({ fail: { "yachts update": "XX000" } });
  assert.equal(failed.status, 503);
  assert.deepEqual(failed.database.removedFiles, stored(failed.database));

  const { status, yacht: card, database } = await change();
  assert.equal(status, 200);
  assert.equal(card.crewSize, 8);
  assert.deepEqual(database.removedFiles, [`yacht-photos/${ownPath}`]);
  const { values } = database.writes[0];
  assert.equal(`yacht-photos/${values.photo_path}`, stored(database)[0]);
  assert.equal("owner_id" in values, false);

  // Without its photo, or without a change of it.
  const removed = await change(
    {},
    yachtForm({ ...details, removePhoto: true }),
  );
  assert.equal(removed.yacht.photoUrl, null);
  assert.deepEqual(removed.database.removedFiles, [`yacht-photos/${ownPath}`]);
  const kept = await change({}, yachtForm());
  assert.equal(fileBehind(kept.yacht.photoUrl), `yacht-photos/${ownPath}`);
  assert.deepEqual(kept.database.removedFiles, []);
  const added = await change({}, undefined, yacht({ photo_path: null }));
  assert.equal(added.status, 200);
  assert.deepEqual(added.database.removedFiles, []);
});

test("a photo that another window saved in the meantime stays", async () => {
  const row = yacht();
  const database = scene([row]);
  const { from } = database;
  let reads = 0;
  database.from = (table) => {
    // After this window has read the yacht, the other one saves its photo.
    if (table === "yachts" && reads++) row.photo_path = "newer";
    return from(table);
  };
  const body = yachtForm(details, photo);
  const answer = await ask("PATCH", database, { id: yachtId, body });
  assert.deepEqual([answer.status, answer.code], [409, "yacht_changed"]);
  assert.equal(row.photo_path, "newer");
  assert.deepEqual(database.removedFiles, stored(database));
});

test("only captain, owner and management accounts add a yacht", async (t) => {
  quiet(t);
  const body = () => yachtForm(details, photo);
  for (const role of ["captain", "owner", "management"]) {
    const database = scene([], { role });
    assert.equal((await ask("POST", database, { body: body() })).status, 201);
    assert.equal((await ask("GET", database)).canAddYacht, true, role);
  }

  // Yachts that were added before stay with their account.
  const crew = scene([yacht()], { role: "crew" });
  const refused = await ask("POST", crew, { body: body() });
  assert.deepEqual(
    [refused.status, refused.code],
    [403, "yacht_account_required"],
  );
  assert.deepEqual([crew.writes, stored(crew)], [[], []]);
  const list = await ask("GET", crew);
  assert.equal(list.canAddYacht, false);
  assert.equal(list.yachts.length, 1);
  const changed = await ask("PATCH", crew, { id: yachtId, body: yachtForm() });
  assert.equal(changed.status, 200);

  const unknown = scene([], { fail: { marketplace_entitlements: "XX000" } });
  assert.equal((await ask("POST", unknown, { body: body() })).status, 503);
  assert.deepEqual([unknown.writes, stored(unknown)], [[], []]);
  assert.equal((await ask("GET", unknown)).canAddYacht, true);
});
