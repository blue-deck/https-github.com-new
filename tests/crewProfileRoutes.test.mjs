import assert from "node:assert/strict";
import test from "node:test";
import { kaan, work } from "./helpers/crewProfiles.mjs";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";
import { fileBehind, picture } from "./helpers/photos.mjs";

const member = "10000000-0000-4000-8000-000000000003";
const profileId = "40000000-0000-4000-8000-000000000001";
const otherId = "50000000-0000-4000-8000-000000000001";
const experienceId = "a0000000-0000-4000-8000-000000000001";
const theirExperienceId = "a0000000-0000-4000-8000-000000000009";
const paperId = "c0000000-0000-4000-8000-000000000001";
const theirPaperId = "c0000000-0000-4000-8000-000000000009";
const newId = "e0000000-0000-4000-8000-000000000001";
const wishes = (settings) => `__BLUDECK_FIND_CREW__${JSON.stringify(settings)}`;

/**
 * The server with the profile of one member next to somebody else's.
 * `answers` are what the functions of the database say, `later` is what
 * happens once the answer is out.
 */
function office({
  role = "crew",
  profile = {},
  answers = {},
  fail,
  files,
} = {}) {
  const say = {
    bluedeck_crew_photo_is_used: { data: false, error: null },
    ...answers,
  };
  const database = fakeDatabase(
    {
      crew_profiles: [
        {
          id: profileId,
          user_id: member,
          public_crew_id: "55DF22F1",
          full_name: "Elif Kaya",
          current_position: "Deckhand",
          profile_photo_url: `${member}/portrait.jpg`,
          notes: wishes({
            availabilityStatus: "In 1 month",
            employmentTypes: ["Seasonal"],
          }),
          ...profile,
        },
      ],
      marketplace_entitlements: [
        {
          user_id: member,
          account_role: role,
          posting_status: "enabled",
          plan_code: "free",
          entitlement_source: "self_service",
        },
      ],
      crew_experiences: [
        {
          id: experienceId,
          crew_profile_id: profileId,
          yacht_name: "S/Y Rüzgâr",
          start_date: "2022-04-01",
          photo_url: `${profileId}/deck.webp`,
          references_on_request: true,
        },
        {
          id: theirExperienceId,
          crew_profile_id: otherId,
          photo_url: `${otherId}/deck.webp`,
        },
      ],
      crew_references: [
        {
          crew_profile_id: profileId,
          crew_experience_id: experienceId,
          name: "Kaan Demir",
          show_on_cv: false,
        },
      ],
      crew_documents: [
        {
          id: paperId,
          crew_profile_id: profileId,
          document_type: "Passport",
          expiry_date: "2031-05-01",
          show_on_cv: false,
          file_url: `${profileId}/passport.pdf`,
        },
        { id: theirPaperId, crew_profile_id: otherId, document_type: "Visa" },
      ],
    },
    {
      fail,
      files,
      unique: { crew_documents: "id" },
      onRpc: (name) => say[name] || { data: null, error: null },
    },
  );
  const later = [];
  const mocks = {
    ...signedInMocks(database),
    "next/server": { NextResponse: Response, after: (job) => later.push(job) },
  };
  const route = (path) => loadModule(`app/api/crew/profile/${path}`, mocks);
  const experiences = route("experiences/[experienceId]/route.ts");
  const papers = route("certificates/[certificateId]/route.ts");
  const own = route("route.ts");
  const send = (handler, method, body, id, names) =>
    handler[method](memberRequest(method, { userId: member, body }), {
      params: Promise.resolve(names(id)),
    });
  return {
    database,
    /** What the member does; the answer comes with its status. */
    read: (userId = member) => own.GET(memberRequest("GET", { userId })),
    change: (body) =>
      own.PATCH(memberRequest("PATCH", { userId: member, body })),
    experience: (method, id, body) =>
      send(experiences, method, body, id, (experienceId) => ({ experienceId })),
    paper: (method, id, body) =>
      send(papers, method, body, id, (certificateId) => ({ certificateId })),
    async afterwards() {
      for (const job of later.splice(0)) await job();
    },
  };
}

async function refused(response, status, code) {
  const answer = await response.json();
  assert.deepEqual([response.status, answer.code], [status, code]);
  assert.equal(answer.ok, false);
  assert.doesNotMatch(JSON.stringify(answer), /Private details/);
  return answer;
}
const problem = (code, message = "Private details") => ({
  data: null,
  error: { code, message },
});
const quiet = (t) => t.mock.method(console, "error", () => {});
const saved = { data: true, error: null };

test("a member reads everything they have written about themselves", async () => {
  const response = await office().read();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  const { profile } = await response.json();
  assert.equal(profile.id, profileId);
  assert.equal(profile.availability, "In 1 month");
  assert.deepEqual(profile.employmentTypes, ["Seasonal"]);
  assert.equal(
    fileBehind(profile.photo),
    `crew-portfolio/${member}/portrait.jpg`,
  );

  // Also what is not on the CV.
  const [experience, ...more] = profile.experiences;
  assert.deepEqual(more, []);
  assert.equal(experience.referencesOnRequest, true);
  assert.equal(experience.references[0].name, "Kaan Demir");
  assert.equal(
    fileBehind(experience.photo),
    `crew-portfolio/${profileId}/deck.webp`,
  );
  assert.deepEqual(profile.certificates, [
    {
      id: paperId,
      name: "Passport",
      validUntil: "2031-05-01",
      neverExpires: false,
      onCv: false,
      hasFile: true,
      file: `https://signed.example/crew-documents/${profileId}/passport.pdf`,
    },
  ]);
  assert.equal(profile.completion.complete, false);
  assert.ok(profile.completion.missing.includes("about"));
  assert.doesNotMatch(JSON.stringify(profile), /__BLUDECK|user_id|Visa/);
});

test("profiles belong to crew and captains", async () => {
  assert.equal((await office({ role: "captain" }).read()).status, 200);
  for (const role of ["owner", "management"]) {
    await refused(await office({ role }).read(), 403, "crew_only");
  }
  assert.equal((await office().read("")).status, 401);
});

test("only the changed fields go to the database", async () => {
  const desk = office({ answers: { bluedeck_save_crew_profile: saved } });
  const response = await desk.change({
    phone: "0090 532 111 22 33",
    about: "",
    position: "Bosun",
    heightCm: null,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(desk.database.rpcs, [
    {
      name: "bluedeck_save_crew_profile",
      args: {
        p_user_id: member,
        p_changes: {
          phone: "+90 532 111 22 33",
          bio: null,
          current_position: "Bosun",
          current_positions: ["Bosun"],
          height_cm: null,
        },
      },
    },
  ]);
  // The page gets the whole profile back.
  assert.equal((await response.json()).profile.id, profileId);
});

test("a wish leaves the other wishes and the availability as they are", async () => {
  const desk = office({ answers: { bluedeck_save_crew_profile: saved } });
  await desk.change({ preferredRegions: ["Caribbean"] });
  const [{ args }] = desk.database.rpcs;
  assert.deepEqual(Object.keys(args.p_changes), ["notes"]);
  const { parseCrewDiscoverySettings } = loadModule("app/lib/crewDiscovery.ts");
  const kept = parseCrewDiscoverySettings(args.p_changes.notes);
  assert.equal(kept.availabilityStatus, "In 1 month");
  assert.deepEqual(kept.employmentTypes, ["Seasonal"]);
  assert.deepEqual(kept.preferredLocations, ["Caribbean"]);
});

test("what cannot be right changes nothing", async () => {
  const desk = office();
  for (const body of [{ name: "" }, { user_id: otherId }, { gender: "x" }]) {
    await refused(await desk.change(body), 400, "invalid_fields");
  }
  const form = new FormData();
  form.set("experience", "not json");
  for (const body of [form, new FormData()]) {
    const answer = await desk.experience("PUT", newId, body);
    await refused(answer, 400, "invalid_fields");
  }
  await refused(
    await desk.paper("PUT", newId, { name: "Passport" }),
    400,
    "invalid_fields",
  );
  assert.deepEqual([desk.database.rpcs, desk.database.writes], [[], []]);
});

test("the member learns why something was not saved", async (t) => {
  const log = quiet(t);
  for (const [error, status, code] of [
    [problem("BD010"), 400, "refused_words"],
    [problem("XX000"), 500, undefined],
  ]) {
    const desk = office({ answers: { bluedeck_save_crew_profile: error } });
    await refused(await desk.change({ about: "Hello" }), status, code);
  }
  const full = office({
    answers: {
      bluedeck_save_crew_experience: problem(
        "23514",
        "Crew experience row limit reached.",
      ),
    },
  });
  await refused(
    await full.experience("PUT", newId, formOf(work())),
    409,
    "full",
  );
  // Only what BlueDeck has to look at is written down.
  assert.equal(log.mock.callCount(), 1);
});

test("what is saved counts, also when it cannot be read back", async (t) => {
  quiet(t);
  const desk = office({
    answers: { bluedeck_save_crew_profile: saved },
    fail: { crew_references: "XX000" },
  });
  const response = await desk.change({ about: "Hello" });
  assert.deepEqual(await response.json(), { ok: true, profile: null });
  await refused(await desk.read(), 500);
});

/** An experience as the window sends it. */
function formOf(experience, more = {}) {
  const { id, photo, ...entry } = experience;
  assert.ok(id && photo !== undefined);
  const form = new FormData();
  form.set("experience", JSON.stringify(entry));
  for (const [name, value] of Object.entries(more)) form.set(name, value);
  return form;
}
const savedExperience = (replacedPhoto = null) => ({
  bluedeck_save_crew_experience: { data: { replacedPhoto }, error: null },
});
const photo = async () =>
  new File([await picture(40, 30).jpeg().toBuffer()], "deck.jpg", {
    type: "image/jpeg",
  });

test("an experience is saved in one piece with its people", async () => {
  const desk = office({ answers: savedExperience() });
  const form = formOf(work({ references: [kaan] }));
  const response = await desk.experience("PUT", newId, form);
  assert.equal(response.status, 200);
  const [{ name, args }] = desk.database.rpcs;
  assert.equal(name, "bluedeck_save_crew_experience");
  assert.deepEqual(args, {
    p_user_id: member,
    p_experience_id: newId,
    // Nothing is said about the photo, so it stays as it is.
    p_experience: {
      yacht_name: "S/Y Rüzgâr",
      position: "Deckhand",
      start_date: "2022-04-01",
      end_date: "2025-10-31",
      yacht_type: "Sailing yacht",
      yacht_program: "Charter",
      yacht_size: "32 m",
      location: "Göcek",
      description: "Varnish, tenders and guests.",
      references_on_request: false,
    },
    p_references: [kaan],
  });
});

test("work elsewhere has no details of a yacht", async () => {
  const desk = office({ answers: savedExperience() });
  await desk.experience(
    "PUT",
    newId,
    formOf(work({ elsewhere: true, endDate: "", duties: "" })),
  );
  const [{ args }] = desk.database.rpcs;
  const { yacht_type, yacht_program, yacht_size, end_date, description } =
    args.p_experience;
  assert.equal(yacht_type, "__BLUDECK_OTHER_WORK__");
  assert.deepEqual(
    [yacht_program, yacht_size, end_date, description],
    [null, null, null, null],
  );
});

test("a new photo takes the place of the one before", async () => {
  // A photo that something else still shows stays where it is.
  const desk = office({
    answers: {
      ...savedExperience(`${profileId}/deck.webp`),
      bluedeck_crew_photo_is_used: saved,
    },
  });
  const { database } = desk;
  const form = formOf(work(), { photo: await photo() });
  await desk.experience("PUT", experienceId, form);
  const [{ file, bytes, options }] = database.uploads;
  assert.match(
    file,
    new RegExp(`^crew-portfolio/${profileId}/experience-.+\\.webp$`),
  );
  assert.equal(options.contentType, "image/webp");
  assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
  assert.equal(
    `crew-portfolio/${database.rpcs[0].args.p_experience.photo_url}`,
    file,
  );
  await desk.afterwards();
  assert.deepEqual(database.removedFiles, []);

  const other = office({ answers: savedExperience(`${profileId}/old.webp`) });
  await other.experience(
    "PUT",
    experienceId,
    formOf(work(), { removePhoto: "true" }),
  );
  assert.equal(other.database.rpcs[0].args.p_experience.photo_url, null);
  await other.afterwards();
  assert.deepEqual(other.database.removedFiles, [
    `crew-portfolio/${profileId}/old.webp`,
  ]);
});

test("a photo nobody will see is not left behind", async (t) => {
  quiet(t);
  for (const [answer, status, code] of [
    // A record of somebody else.
    [{ data: null, error: null }, 404, "not_found"],
    [problem("XX000"), 500, undefined],
  ]) {
    const desk = office({ answers: { bluedeck_save_crew_experience: answer } });
    const form = formOf(work(), { photo: await photo() });
    await refused(
      await desk.experience("PUT", theirExperienceId, form),
      status,
      code,
    );
    await desk.afterwards();
    assert.deepEqual(
      desk.database.removedFiles,
      desk.database.uploads.map(({ file }) => file),
    );
    assert.equal(desk.database.removedFiles.length, 1);
  }
});

test("a file that is no photo is refused before anything is saved", async (t) => {
  quiet(t);
  const desk = office({ answers: savedExperience() });
  const send = (file) =>
    desk.experience("PUT", newId, formOf(work(), { photo: file }));
  const jpeg = { type: "image/jpeg" };
  await refused(
    await send(new File(["<svg/>"], "a.svg", { type: "image/svg+xml" })),
    415,
    "invalid_photo_type",
  );
  await refused(
    await send(new File(["not a photo"], "a.jpg", jpeg)),
    415,
    "invalid_photo_data",
  );
  const large = new File([Buffer.alloc(4 * 1024 * 1024 + 1)], "a.jpg", jpeg);
  await refused(await send(large), 413, "photo_too_large");
  assert.deepEqual(desk.database.rpcs, []);

  const down = office({ fail: { "crew-portfolio": "XX000" } });
  const form = formOf(work(), { photo: await photo() });
  await refused(
    await down.experience("PUT", newId, form),
    502,
    "photo_upload_failed",
  );
  assert.deepEqual(down.database.rpcs, []);
});

test("an experience is deleted by its owner only", async () => {
  const desk = office();
  await refused(
    await desk.experience("DELETE", theirExperienceId),
    404,
    "not_found",
  );
  await refused(await desk.experience("DELETE", "1"), 404, "not_found");
  const response = await desk.experience("DELETE", experienceId.toUpperCase());
  assert.deepEqual((await response.json()).profile.experiences, []);
  await desk.afterwards();
  assert.deepEqual(desk.database.removedFiles, [
    `crew-portfolio/${profileId}/deck.webp`,
  ]);
});

const passport = {
  name: "Passport",
  validUntil: "2032-01-01",
  neverExpires: false,
  onCv: true,
};

test("a paper that is sent twice is one paper", async () => {
  const desk = office();
  const added = () =>
    desk.database.writes.filter(({ kind }) => kind === "insert");
  const send = async (validUntil) => {
    const response = await desk.paper("PUT", newId, {
      ...passport,
      name: "ENG1 Medical",
      validUntil,
    });
    const { profile } = await response.json();
    return profile.certificates.map((paper) => [paper.name, paper.validUntil]);
  };
  assert.deepEqual(await send("2032-01-01"), [
    ["Passport", "2031-05-01"],
    ["ENG1 Medical", "2032-01-01"],
  ]);
  assert.deepEqual(added()[0].rows, [
    {
      id: newId,
      crew_profile_id: profileId,
      document_type: "ENG1 Medical",
      category: "Medical",
      expiry_date: "2032-01-01",
      no_expiry: false,
      show_on_cv: true,
    },
  ]);
  // The same window once more, after an answer that got lost.
  assert.deepEqual(await send("2033-01-01"), [
    ["Passport", "2031-05-01"],
    ["ENG1 Medical", "2033-01-01"],
  ]);
  assert.equal(added().length, 1);
});

test("the file of a paper stays, changes or goes as the member says", async () => {
  const stored = `${profileId}/new.pdf`;
  const desk = office({ files: [`crew-documents/${stored}`] });
  const fileOf = async (change) => {
    const response = await desk.paper("PUT", paperId, {
      ...passport,
      ...change,
    });
    assert.equal(response.status, 200);
    return desk.database.writes.at(-1).values;
  };
  assert.equal("file_url" in (await fileOf({})), false);
  assert.equal((await fileOf({ file: stored })).file_url, stored);
  assert.equal((await fileOf({ file: null })).file_url, null);
  // A paper that never expires has no date.
  assert.equal((await fileOf({ neverExpires: true })).expiry_date, null);

  // The database has queued what was replaced; it goes once the answer is out.
  assert.deepEqual(desk.database.rpcs, []);
  await desk.afterwards();
  assert.deepEqual(
    desk.database.rpcs.map(({ name }) => name),
    ["bluedeck_claim_storage_deletions", "bluedeck_claim_storage_deletions"],
  );

  const written = desk.database.writes.length;
  for (const file of [
    `${profileId}/never-stored.pdf`,
    `${otherId}/passport.pdf`,
    `https://example.com/${stored}`,
    7,
  ]) {
    const answer = await desk.paper("PUT", paperId, { ...passport, file });
    await refused(answer, 400, "file_missing");
  }
  assert.equal(desk.database.writes.length, written);
});

test("nobody changes or deletes the paper of somebody else", async () => {
  const desk = office();
  await refused(
    await desk.paper("PUT", theirPaperId, passport),
    404,
    "not_found",
  );
  await refused(await desk.paper("DELETE", theirPaperId), 404, "not_found");
  await refused(await desk.paper("DELETE", "1"), 404, "not_found");
  assert.deepEqual(
    desk.database.writes.filter(({ rows }) => rows.length),
    [],
  );

  const response = await desk.paper("DELETE", paperId);
  assert.deepEqual((await response.json()).profile.certificates, []);
  await desk.afterwards();
  assert.equal(desk.database.rpcs.length, 1);
});
