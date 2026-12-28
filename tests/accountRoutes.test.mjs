import assert from "node:assert/strict";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  signedInMocks,
} from "./helpers/loadModule.mjs";
import { fileBehind } from "./helpers/photos.mjs";

const member = "11111111-1111-4111-8111-111111111111";
const stranger = "22222222-2222-4222-8222-222222222222";
const noTies = {
  yachts: 0,
  openJobPosts: 0,
  yachtsOnBoard: 0,
  openApplications: 0,
  teamLinks: 0,
};
const refused = (code) => ({
  data: null,
  error: { code, message: "Private database details" },
});
const found = (data) => ({ data, error: null });

const quiet = (t) => t.mock.method(console, "error", () => {});

/** One of the account routes, with what the database answers to it. */
function route(path, answers = {}, account) {
  const database = fakeDatabase(
    {},
    { onRpc: (name) => answers[name] || found(null) },
  );
  return {
    database,
    ...loadModule(
      `app/api/account${path}/route.ts`,
      signedInMocks(database, account),
    ),
  };
}

async function refusal(response, status, code) {
  assert.equal(response.status, status);
  assert.match(response.headers.get("cache-control"), /private.*no-store/);
  const answer = await response.json();
  assert.equal(answer.ok, false);
  if (code) assert.equal(answer.code, code);
  assert.doesNotMatch(JSON.stringify(answer), /Private database/);
  return answer;
}

test("nobody reaches an account without being signed in", async () => {
  for (const [path, method] of [
    ["/capabilities", "GET"],
    ["", "GET"],
    ["", "PATCH"],
    ["/type", "POST"],
    ["/email", "POST"],
    ["/photo", "PUT"],
    ["/photo", "DELETE"],
  ]) {
    const api = route(path);
    const body = method === "GET" ? undefined : { name: "Elif Kaya" };
    await refusal(await api[method](memberRequest(method, { body })), 401);
    assert.deepEqual(api.database.rpcs, []);
  }
});

const profile = "40000000-0000-4000-8000-000000000001";
const opened = (change) => ({
  bluedeck_open_account: found({
    role: "crew",
    position: "Deckhand",
    name: "Elif Kaya",
    photo: `${member}/dashboard-1.jpg`,
    profileId: profile,
    crewId: "3A77719F",
    canPublishJobs: false,
    profileHidden: false,
    blocksPeople: false,
    complete: true,
    ...change,
  }),
});

const abilities = async (answers, account) => {
  const api = route("/capabilities", answers, account);
  const response = await api.GET(memberRequest("GET", { userId: member }));
  assert.equal(response.status, 200);
  assert.deepEqual(api.database.rpcs, [
    { name: "bluedeck_open_account", args: { p_user_id: member } },
  ]);
  return withPhotoFile(await response.json());
};

/** An answer with the file its link to a photo stands for. */
const withPhotoFile = ({ photo, ...answer }) => ({
  ...answer,
  photo: photo && fileBehind(photo),
});

test("an account may do what its type allows", async () => {
  assert.deepEqual(await abilities(opened()), {
    ok: true,
    name: "Elif Kaya",
    email: "member@example.invalid",
    photo: `crew-portfolio/${member}/dashboard-1.jpg`,
    isAdmin: false,
    role: "crew",
    position: "Deckhand",
    crewId: "3A77719F",
    canManageYachts: false,
    canPostJobs: false,
    canApplyToJobs: true,
    canUseCrewWorkspace: true,
    canSeeCrewPersonalDetails: false,
    profileHidden: false,
    blocksPeople: false,
  });

  const captain = await abilities(
    opened({ role: "captain", position: "Captain", canPublishJobs: true }),
  );
  assert.equal(captain.canManageYachts, true);
  assert.equal(captain.canPostJobs, true);
  assert.equal(captain.canUseCrewWorkspace, true);

  for (const role of ["owner", "management"]) {
    const may = await abilities(opened({ role, canPublishJobs: true }));
    assert.equal(may.canManageYachts, true, role);
    assert.equal(may.canApplyToJobs, false, role);
    assert.equal(may.canUseCrewWorkspace, false, role);
  }
});

test("every page knows whose account this is", async () => {
  // From the early days: stored with the profile, and without a name.
  const older = await abilities(
    opened({ name: null, photo: `${profile}/portrait.jpg` }),
  );
  assert.equal(older.name, "");
  assert.equal(older.photo, `crew-portfolio/${profile}/portrait.jpg`);

  // Neither a missing photo nor somebody else's is shown.
  for (const photo of [null, "", `${stranger}/portrait.jpg`, "../x.jpg"]) {
    assert.equal((await abilities(opened({ photo }))).photo, "", photo);
  }
  const administrator = await abilities(opened(), {
    app_metadata: { bluedeck_admin: true },
  });
  assert.equal(administrator.isAdmin, true);
});

const change = (api, path) =>
  api.PUT(memberRequest("PUT", { userId: member, body: { path } }));

test("a new photo takes the place of the one before", async () => {
  const api = route("/photo", { bluedeck_change_own_photo: found(true) });
  const path = `${member}/dashboard-2.jpg`;
  const response = await change(api, path);
  assert.equal(response.status, 200);
  assert.deepEqual(withPhotoFile(await response.json()), {
    ok: true,
    photo: `crew-portfolio/${path}`,
  });

  const removed = await api.DELETE(memberRequest("DELETE", { userId: member }));
  assert.equal(removed.status, 200);
  assert.deepEqual(await removed.json(), { ok: true, photo: "" });
  assert.deepEqual(
    api.database.rpcs.map(({ args }) => args),
    [
      { p_user_id: member, p_path: path },
      { p_user_id: member, p_path: "" },
    ],
  );
});

test("only a photo of the member's own is shown as theirs", async (t) => {
  const api = route("/photo", { bluedeck_change_own_photo: found(true) });
  for (const path of [undefined, "", 42, null, "x".repeat(1_025)]) {
    await refusal(await change(api, path), 400, "invalid_photo");
  }
  assert.deepEqual(api.database.rpcs, []);

  // The database looks where the photo is stored and whose it is.
  const foreign = route("/photo", { bluedeck_change_own_photo: found(false) });
  await refusal(
    await change(foreign, `${stranger}/portrait.jpg`),
    400,
    "invalid_photo",
  );
  quiet(t);
  const failing = route("/photo", {
    bluedeck_change_own_photo: refused("57014"),
  });
  await refusal(await change(failing, `${member}/dashboard-2.jpg`), 500);
});

test("a member learns that the profile was taken down and that people are hidden", async () => {
  const told = await abilities(
    opened({ profileHidden: true, blocksPeople: true }),
  );
  assert.equal(told.profileHidden, true);
  assert.equal(told.blocksPeople, true);
  // An account without a crew profile has no number.
  const owner = await abilities(opened({ role: "owner", crewId: null }));
  assert.equal(owner.crewId, "");
});

test("personal crew details are for hiring accounts and the administrator", async () => {
  const canSee = async (change, account) =>
    (await abilities(opened(change), account)).canSeeCrewPersonalDetails;

  assert.equal(await canSee({}), false);
  assert.equal(await canSee({ role: "captain", canPublishJobs: true }), true);
  // Publishing was paused for this account.
  assert.equal(await canSee({ role: "captain" }), false);
  assert.equal(
    await canSee({}, { app_metadata: { bluedeck_admin: true } }),
    true,
  );
});

test("an account the database could not complete is never reported as ready", async (t) => {
  const log = quiet(t);
  for (const answer of [
    refused("PGRST002"),
    found(null),
    found({ role: "crew", complete: false }),
    found({ role: "visitor", complete: true }),
  ]) {
    const api = route("/capabilities", { bluedeck_open_account: answer });
    await refusal(await api.GET(memberRequest("GET", { userId: member })), 503);
  }
  assert.equal(log.mock.callCount(), 4);
});

const settings = {
  bluedeck_account_settings: found({
    name: "Elif Kaya",
    role: "crew",
    position: "Stewardess",
    ties: { ...noTies, openApplications: 2 },
  }),
};

test("the settings show the account and what its type is tied to", async () => {
  const api = route("", settings, { email: "elif@example.invalid" });
  const response = await api.GET(memberRequest("GET", { userId: member }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    name: "Elif Kaya",
    email: "elif@example.invalid",
    newEmail: null,
    role: "crew",
    position: "Stewardess",
    ties: { ...noTies, openApplications: 2 },
  });
});

test("a new address waits only as long as its links work", async () => {
  const waiting = async (minutes) => {
    const api = route("", settings, {
      new_email: "new@example.invalid",
      email_change_sent_at: new Date(
        Date.now() - minutes * 60_000,
      ).toISOString(),
    });
    const response = await api.GET(memberRequest("GET", { userId: member }));
    return (await response.json()).newEmail;
  };
  assert.equal(await waiting(5), "new@example.invalid");
  assert.equal(await waiting(61), null);
});

test("settings that cannot be read are an error, without details", async (t) => {
  quiet(t);
  const api = route("", { bluedeck_account_settings: refused("42501") });
  await refusal(await api.GET(memberRequest("GET", { userId: member })), 500);
});

const rename = (api, name) =>
  api.PATCH(memberRequest("PATCH", { userId: member, body: { name } }));

test("a name is saved without superfluous spaces", async () => {
  const api = route("", { bluedeck_change_account_name: found(true) });
  const response = await rename(api, "  Elif   Şahin Kaya ");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { name: "Elif Şahin Kaya" });
  assert.deepEqual(api.database.rpcs, [
    {
      name: "bluedeck_change_account_name",
      args: { p_user_id: member, p_full_name: "Elif Şahin Kaya" },
    },
  ]);
});

test("something that is no name reaches no record", async (t) => {
  const api = route("", { bluedeck_change_account_name: found(true) });
  for (const name of ["", " ", "E", "x".repeat(121), 42, null]) {
    await refusal(await rename(api, name), 400, "invalid_name");
  }
  assert.deepEqual(api.database.rpcs, []);

  quiet(t);
  for (const answer of [refused("23514"), found(false)]) {
    const failing = route("", { bluedeck_change_account_name: answer });
    await refusal(await rename(failing, "Elif Kaya"), 500);
  }
  const words = route("", { bluedeck_change_account_name: refused("BD010") });
  await refusal(await rename(words, "Elif Kaya"), 400, "refused_words");
});

const turnInto = (api, body) =>
  api.POST(memberRequest("POST", { userId: member, body }));

test("an account changes its type together with its position", async () => {
  const api = route("/type", {
    bluedeck_change_account_role: found({
      ok: true,
      role: "crew",
      position: "Chief Steward/ess",
    }),
  });
  const response = await turnInto(api, {
    role: "crew",
    position: "Chief Stewardess",
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    role: "crew",
    position: "Chief Steward/ess",
  });
  // The position is saved under the one name it is listed by.
  assert.deepEqual(api.database.rpcs[0].args, {
    p_user_id: member,
    p_role: "crew",
    p_position: "Chief Steward/ess",
  });
});

test("open work keeps an account what it is, and the answer names the work", async () => {
  const api = route("/type", {
    bluedeck_change_account_role: found({
      ok: false,
      reason: "open_work",
      ties: { yachts: 1, openJobPosts: 2 },
    }),
  });
  const answer = await refusal(
    await turnInto(api, { role: "crew", position: "Deckhand" }),
    409,
    "open_work",
  );
  assert.deepEqual(answer.ties, { ...noTies, yachts: 1, openJobPosts: 2 });
});

test("only a real type with a real position is accepted", async (t) => {
  const api = route("/type");
  for (const body of [
    {},
    { role: "crew" },
    { role: "crew", position: "Astronaut" },
    { role: "administrator", position: "Captain" },
    { role: ["crew"], position: "Deckhand" },
  ]) {
    await refusal(await turnInto(api, body), 400, "invalid_type");
  }
  assert.deepEqual(api.database.rpcs, []);

  quiet(t);
  for (const answer of [
    refused("42501"),
    found(null),
    found({ ok: false, reason: "not_found" }),
  ]) {
    const failing = route("/type", { bluedeck_change_account_role: answer });
    await refusal(
      await turnInto(failing, { role: "crew", position: "Deckhand" }),
      500,
    );
  }
});

/** The e-mail route together with what the sign-in service answers. */
async function askForAddress(t, email, answer) {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (address, request) => {
    asked.push({ address: new URL(address), request });
    if (answer instanceof Error) throw answer;
    return Response.json(answer.body || {}, { status: answer.status });
  });
  const api = route("/email", {}, { email: "elif@example.invalid" });
  const response = await api.POST(
    memberRequest("POST", { userId: member, body: { email } }),
  );
  t.mock.restoreAll();
  return { response, asked };
}

test("a new address is asked for with the member's own session", async (t) => {
  const { response, asked } = await askForAddress(t, " New@Example.invalid ", {
    status: 200,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { sentTo: "new@example.invalid" });

  assert.equal(asked.length, 1);
  const { address, request } = asked[0];
  assert.equal(address.pathname, "/auth/v1/user");
  assert.equal(request.method, "PUT");
  assert.equal(request.headers.Authorization, `Bearer ${member}`);
  assert.deepEqual(JSON.parse(request.body), { email: "new@example.invalid" });
  // The links lead back to the page that finishes the change.
  const back = new URL(address.searchParams.get("redirect_to"));
  assert.equal(back.pathname, "/auth/confirm");
  assert.equal(back.searchParams.get("next"), "/settings");
  assert.equal(back.searchParams.get("for"), "email");
});

test("nobody learns whether an address belongs to somebody else", async (t) => {
  const taken = await askForAddress(t, "taken@example.invalid", {
    status: 422,
    body: { error_code: "email_exists" },
  });
  const free = await askForAddress(t, "taken@example.invalid", { status: 200 });
  assert.equal(taken.response.status, free.response.status);
  assert.deepEqual(await taken.response.json(), await free.response.json());
});

test("an address that cannot be used is refused before anything is sent", async (t) => {
  for (const [email, code] of [
    ["", "invalid_email"],
    ["elif", "invalid_email"],
    ["elif@example", "invalid_email"],
    [["elif@example.invalid"], "invalid_email"],
    ["ELIF@example.invalid", "same_email"],
  ]) {
    const { response, asked } = await askForAddress(t, email, { status: 200 });
    await refusal(response, 400, code);
    assert.equal(asked.length, 0);
  }
});

test("each answer of the sign-in service has its own message", async (t) => {
  const ask = (answer) => askForAddress(t, "new@example.invalid", answer);
  await refusal(
    (
      await ask({
        status: 429,
        body: { error_code: "over_email_send_rate_limit" },
      })
    ).response,
    429,
    "rate_limited",
  );
  await refusal(
    (await ask({ status: 400, body: { error_code: "email_address_invalid" } }))
      .response,
    400,
    "invalid_email",
  );

  quiet(t);
  await refusal((await ask({ status: 500 })).response, 503);
  quiet(t);
  await refusal((await ask(new Error("unreachable"))).response, 503);
});
