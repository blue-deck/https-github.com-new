import assert from "node:assert/strict";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";
import { fileBehind } from "./helpers/photos.mjs";

const crew = "10000000-0000-4000-8000-000000000003";
const somebodyElse = "10000000-0000-4000-8000-000000000009";
const profileId = "40000000-0000-4000-8000-000000000001";
const photoId = "90000000-0000-4000-8000-000000000001";
const foreignPhotoId = "90000000-0000-4000-8000-000000000009";
const file = `${profileId}/deck.jpg`;

const quiet = (t) => t.mock.method(console, "error", () => {});
const refused = (code) => ({
  data: null,
  error: { code, message: "Private database details" },
});

/** A crew member with one photo, next to the photo of somebody else. */
function gallery({
  role = "crew",
  photo = {},
  profile = {},
  experiences = [],
  answers = {},
  fail,
} = {}) {
  return fakeDatabase(
    {
      crew_profiles: [
        {
          id: profileId,
          user_id: crew,
          public_crew_id: "55DF22F1",
          full_name: "Elif Kaya",
          ...profile,
        },
      ],
      crew_experiences: experiences,
      marketplace_entitlements: [
        {
          user_id: crew,
          account_role: role,
          posting_status: "enabled",
          plan_code: "free",
          entitlement_source: "self_service",
        },
      ],
      crew_portfolio_photos: [
        {
          id: photoId,
          crew_profile_id: profileId,
          image_url: file,
          show_on_profile: true,
          ...photo,
        },
        {
          id: foreignPhotoId,
          crew_profile_id: somebodyElse,
          image_url: `${somebodyElse}/deck.jpg`,
          show_on_profile: true,
        },
      ],
    },
    { onRpc: (name) => answers[name] || { data: null, error: null }, fail },
  );
}

const photos = (database) =>
  loadModule("app/api/crew/photos/route.ts", signedInMocks(database));
const onePhoto = (database) =>
  loadModule("app/api/crew/photos/[photoId]/route.ts", signedInMocks(database));
const photo = (id) => ({ params: Promise.resolve({ photoId: id }) });

async function refusal(response, status, code) {
  assert.equal(response.status, status);
  const answer = await response.json();
  assert.equal(answer.ok, false);
  if (code) assert.equal(answer.code, code);
  assert.doesNotMatch(JSON.stringify(answer), /Private database/);
  return answer;
}

test("a member sees the own photos through private links", async () => {
  const database = gallery();
  const response = await photos(database).GET(
    memberRequest("GET", { userId: crew }),
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  const { photos: own, ...rest } = await response.json();
  assert.deepEqual(rest, { profileId, crewId: "55DF22F1" });
  assert.deepEqual(
    own.map((photo) => ({ ...photo, url: fileBehind(photo.url) })),
    [{ id: photoId, url: `crew-portfolio/${file}`, onProfile: true }],
  );
});

test("photos belong to crew and captains", async () => {
  for (const [role, status] of [
    ["crew", 200],
    ["captain", 200],
    ["owner", 403],
    ["management", 403],
  ]) {
    const response = await photos(gallery({ role })).GET(
      memberRequest("GET", { userId: crew }),
    );
    assert.equal(response.status, status, role);
    if (status === 403) assert.equal((await response.json()).code, "crew_only");
  }
  await refusal(await photos(gallery()).GET(memberRequest("GET")), 401);
});

const add = (database, path) =>
  photos(database).POST(
    memberRequest("POST", { userId: crew, body: { path } }),
  );

test("a stored file becomes a photo of the signed-in member", async () => {
  const database = gallery({
    answers: {
      bluedeck_add_crew_photo: { data: { ok: true, id: photoId }, error: null },
    },
  });
  const response = await add(database, ` ${file} `);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { id: photoId });
  assert.deepEqual(database.rpcs, [
    {
      name: "bluedeck_add_crew_photo",
      args: { p_user_id: crew, p_storage_path: file },
    },
  ]);
});

test("a photo that cannot be added says why", async (t) => {
  const answer = (result) =>
    add(gallery({ answers: { bluedeck_add_crew_photo: result } }), file);
  await refusal(
    await answer({ data: { ok: false }, error: null }),
    400,
    "file_missing",
  );
  await refusal(await answer(refused("23514")), 409, "gallery_full");
  quiet(t);
  await refusal(await answer(refused("42501")), 500);
});

const arrange = (database, change, id = photoId) =>
  onePhoto(database).PATCH(
    memberRequest("PATCH", { userId: crew, body: { change } }),
    photo(id),
  );

test("a photo is shown, hidden or put first by the database", async () => {
  for (const change of ["show", "hide", "first"]) {
    const database = gallery({
      answers: {
        bluedeck_arrange_crew_photo: { data: { ok: true }, error: null },
      },
    });
    assert.equal((await arrange(database, change)).status, 200, change);
    assert.deepEqual(database.rpcs[0].args, {
      p_user_id: crew,
      p_photo_id: photoId,
      p_change: change,
    });
  }
});

test("a fifth photo does not fit on the profile", async (t) => {
  const answer = (result, change = "show") =>
    arrange(
      gallery({ answers: { bluedeck_arrange_crew_photo: result } }),
      change,
    );
  const full = await refusal(
    await answer({ data: { ok: false, reason: "full" }, error: null }),
    409,
    "profile_full",
  );
  assert.match(full.error, /four photos/);
  await refusal(
    await answer({ data: { ok: false, reason: "not_found" }, error: null }),
    404,
    "photo_not_found",
  );
  await refusal(await answer(null, "enlarge"), 400, "invalid_request");
  await refusal(await arrange(gallery(), "show", "no-photo"), 404);
  quiet(t);
  await refusal(await answer(refused("42501")), 500);
});

const remove = (database, id = photoId) =>
  onePhoto(database).DELETE(
    memberRequest("DELETE", { userId: crew }),
    photo(id),
  );

test("a deleted photo takes its file along", async () => {
  const database = gallery();
  assert.equal((await remove(database)).status, 200);
  assert.deepEqual(database.removedFiles, [`crew-portfolio/${file}`]);
  assert.equal(database.writes.length, 1);
  assert.equal(database.writes[0].kind, "delete");
});

test("an application keeps the photo it was sent with", async (t) => {
  const locked = gallery({
    answers: {
      bluedeck_job_application_media_path_locked: { data: true, error: null },
    },
  });
  assert.equal((await remove(locked)).status, 200);
  assert.deepEqual(locked.removedFiles, []);

  // As long as nobody knows, the file stays as well.
  quiet(t);
  const unknown = gallery({
    answers: { bluedeck_job_application_media_path_locked: refused("57014") },
  });
  assert.equal((await remove(unknown)).status, 200);
  assert.deepEqual(unknown.removedFiles, []);
});

test("a file that is shown elsewhere stays", async (t) => {
  const onProfile = gallery({ profile: { profile_photo_url: file } });
  assert.equal((await remove(onProfile)).status, 200);
  assert.deepEqual(onProfile.removedFiles, []);

  const onExperience = gallery({
    experiences: [{ id: photoId, crew_profile_id: profileId, photo_url: file }],
  });
  assert.equal((await remove(onExperience)).status, 200);
  assert.deepEqual(onExperience.removedFiles, []);

  // The same when it cannot be found out.
  quiet(t);
  const unknown = gallery({ fail: { crew_experiences: "57014" } });
  assert.equal((await remove(unknown)).status, 200);
  assert.deepEqual(unknown.removedFiles, []);
});

test("nobody deletes the photo of somebody else", async () => {
  const database = gallery();
  await refusal(await remove(database, foreignPhotoId), 404);
  assert.deepEqual(
    database.writes.flatMap((write) => write.rows),
    [],
  );
  assert.deepEqual(database.removedFiles, []);
});

test("the file of a photo is only removed from the member's own folder", async () => {
  const database = gallery({
    photo: { image_url: `${somebodyElse}/deck.jpg` },
  });
  assert.equal((await remove(database)).status, 200);
  assert.deepEqual(database.removedFiles, []);
});

test("the public profile shows the chosen photos in their order", () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  const { selectOwnedPublicCrewGallerySources } = loadModule(
    "app/lib/publicCrewSafety.ts",
  );
  const show = (...paths) =>
    selectOwnedPublicCrewGallerySources(
      paths.map((image_url) => ({ image_url })),
      [profileId, crew],
    );

  // Photos from the early days lie in a folder named after the account.
  assert.deepEqual(show(`${crew}/old.jpg`, file), [`${crew}/old.jpg`, file]);
  assert.deepEqual(show(file, `${somebodyElse}/deck.jpg`, file, null), [file]);
  const many = [1, 2, 3, 4, 5].map((number) => `${profileId}/${number}.jpg`);
  assert.deepEqual(show(...many), many.slice(0, 4));
});
