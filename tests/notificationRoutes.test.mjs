import assert from "node:assert/strict";
import test from "node:test";
import {
  fakeDatabase,
  loadModule,
  memberRequest,
  memberSession,
  signedInMocks,
} from "./helpers/loadModule.mjs";

const member = "11111111-1111-4111-8111-111111111111";
const alertId = "20000000-0000-4000-8000-00000000000a";
const administrator = { app_metadata: { bluedeck_admin: true } };
const address = "https://fcm.googleapis.com/fcm/send/device";
const p256dh =
  "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const auth = "BTBZMqHH6r4Tts7J_aSIgg";
const device = { address, p256dh, auth, language: "tr" };

const found = (data) => ({ data, error: null });
const refused = (code) => ({
  data: null,
  error: { code, message: "Private database details" },
});
const quiet = (t) => t.mock.method(console, "error", () => {});

/** One of the addresses, with what the database answers to each function. */
function open(path, answers = {}, account) {
  const answer = (name) =>
    typeof answers[name] === "function" ? answers[name]() : answers[name];
  const database = fakeDatabase(
    {},
    { onRpc: (name) => answer(name) || found(null) },
  );
  const route = loadModule(
    `app/api/${path}/route.ts`,
    signedInMocks(database, account),
  );
  return async (method, { userId = member, query, body } = {}, params = {}) => {
    database.rpcs.length = 0;
    const response = await route[method](
      memberRequest(method, { userId, query, body }),
      { params: Promise.resolve(params) },
    );
    assert.match(response.headers.get("cache-control"), /private.*no-store/);
    const text = await response.text();
    assert.doesNotMatch(text, /Private database/);
    return {
      status: response.status,
      calls: [...database.rpcs],
      ...JSON.parse(text),
    };
  };
}

test("notifications are for members only", async () => {
  for (const [path, method, body, params] of [
    ["notifications", "GET"],
    ["notifications", "PATCH", { link: "/jobs" }],
    ["notifications/unread", "GET"],
    ["notifications/settings", "GET"],
    ["notifications/settings", "PATCH", { byEmail: true }],
    ["notifications/device", "GET"],
    ["notifications/device", "PUT", device],
    ["notifications/device", "DELETE"],
    ["job-alerts", "POST", { search: "" }],
    ["job-alerts/[alertId]", "DELETE", undefined, { alertId }],
    ["admin/mail-service", "GET"],
    ["admin/mail-service", "PUT", { key: "x".repeat(40), language: "tr" }],
    ["admin/mail-service", "DELETE"],
  ]) {
    const name = `${method} ${path}`;
    const answer = await open(path)(method, { userId: "", body }, params);
    assert.equal(answer.status, 401, name);
    assert.equal(answer.code, "login_required", name);
    assert.deepEqual(answer.calls, [], name);
  }
});

test("a failure of the database never leaves BlueDeck in its own words", async (t) => {
  quiet(t);
  for (const [path, method, called, body, params] of [
    ["notifications", "GET", "bluedeck_list_notifications"],
    ["notifications", "PATCH", "bluedeck_mark_notifications_read", { upTo: 4 }],
    ["notifications/unread", "GET", "bluedeck_unread_overview"],
    ["notifications/settings", "GET", "bluedeck_read_notification_settings"],
    [
      "notifications/settings",
      "PATCH",
      "bluedeck_save_notification_settings",
      { byEmail: false },
    ],
    ["notifications/device", "GET", "bluedeck_read_delivery_keys"],
    ["notifications/device", "PUT", "bluedeck_register_push_device", device],
    ["notifications/device", "DELETE", "bluedeck_forget_push_device"],
    ["job-alerts", "POST", "bluedeck_save_job_alert", { search: "" }],
    [
      "job-alerts/[alertId]",
      "DELETE",
      "bluedeck_delete_job_alert",
      undefined,
      { alertId },
    ],
  ]) {
    const ask = open(path, { [called]: refused("XX000") });
    const answer = await ask(method, { body }, params);
    assert.ok(answer.status >= 500, `${method} ${path}`);
    assert.ok(answer.error, `${method} ${path}`);
  }
});

test("the list comes page by page", async () => {
  const list = { notifications: [{ id: 7 }], more: true };
  const ask = open("notifications", {
    bluedeck_list_notifications: found(list),
  });
  const newest = await ask("GET");
  assert.deepEqual([newest.notifications, newest.more], [[{ id: 7 }], true]);
  assert.deepEqual(newest.calls[0].args, {
    p_user_id: member,
    p_before_id: null,
    p_limit: 30,
  });
  const older = await ask("GET", { query: "?before=7" });
  assert.equal(older.calls[0].args.p_before_id, 7);
  for (const before of ["", "0", "-1", "1.5", "abc", "1e400"]) {
    const answer = await ask("GET", { query: `?before=${before}` });
    assert.deepEqual([answer.status, answer.calls], [400, []], before);
  }
});

test("a member marks one page or everything up to an entry as read", async () => {
  const ask = open("notifications");
  const link = `/messages/${alertId}`;
  assert.deepEqual((await ask("PATCH", { body: { link } })).calls[0].args, {
    p_user_id: member,
    p_link: link,
    p_until_id: null,
  });
  assert.deepEqual((await ask("PATCH", { body: { upTo: 12 } })).calls[0].args, {
    p_user_id: member,
    p_link: null,
    p_until_id: 12,
  });
  for (const body of [
    {},
    { link, upTo: 12 },
    { link: "https://evil.example" },
    { link: `/${"x".repeat(200)}` },
    { upTo: "12" },
    { upTo: 0 },
  ]) {
    const answer = await ask("PATCH", { body });
    assert.deepEqual(
      [answer.status, answer.calls],
      [400, []],
      JSON.stringify(body),
    );
  }
});

test("the bell asks for everything with one request", async () => {
  const overview = {
    notifications: 2,
    links: ["/crew/tasks"],
    conversations: 1,
    language: "tr",
  };
  const ask = open("notifications/unread", {
    bluedeck_unread_overview: found(overview),
  });
  const answer = await ask("GET");
  assert.equal(answer.calls.length, 1);
  for (const [name, value] of Object.entries(overview)) {
    assert.deepEqual(answer[name], value, name);
  }
});

test("only what is named in the settings changes", async () => {
  const ask = open("notifications/settings", {
    bluedeck_read_notification_settings: found({ byEmail: true }),
  });
  const read = await ask("GET");
  assert.equal(read.byEmail, true);
  // Whether this very device gets notifications depends on the login.
  assert.deepEqual(read.calls[0].args, {
    p_user_id: member,
    p_session_id: memberSession,
  });

  for (const [body, saved] of [
    [{ byEmail: false }, { p_by_email: false }],
    [{ language: "en" }, { p_language: "en" }],
    [{ topicsOff: [] }, { p_topics_off: [] }],
    [
      { topicsOff: ["documents", "always", "work", "work"] },
      { p_topics_off: ["work", "documents"] },
    ],
  ]) {
    const answer = await ask("PATCH", { body });
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.calls[0].args, {
      p_user_id: member,
      p_language: null,
      p_topics_off: null,
      p_by_email: null,
      ...saved,
    });
  }
  for (const body of [
    { language: "de" },
    { byEmail: "yes" },
    { topicsOff: "work" },
  ]) {
    const answer = await ask("PATCH", { body });
    assert.deepEqual([answer.status, answer.calls], [400, []]);
  }
});

test("the first device makes the keys of BlueDeck, every other one uses them", async () => {
  let kept = { publicKey: null, privateKey: null, mailKey: null };
  const answers = {
    bluedeck_read_delivery_keys: () => found(kept),
    bluedeck_save_push_keys: () => {
      // Somebody else was faster: their pair counts.
      kept = { publicKey: "first", privateKey: "secret", mailKey: "mail" };
      return found(null);
    },
  };
  const ask = open("notifications/device", answers);
  const first = await ask("GET");
  assert.equal(first.key, "first");
  assert.deepEqual(
    first.calls.map(({ name }) => name),
    [
      "bluedeck_read_delivery_keys",
      "bluedeck_save_push_keys",
      "bluedeck_read_delivery_keys",
    ],
  );
  assert.match(first.calls[1].args.p_private_key, /^[0-9a-f]{64}$/);

  const next = await ask("GET");
  assert.equal(next.calls.length, 1);
  // The private key and the one for e-mails never leave the server.
  assert.deepEqual(Object.keys(next).sort(), ["calls", "key", "ok", "status"]);
});

test("a device is told as long as its login lasts", async () => {
  const ask = open("notifications/device", {
    bluedeck_register_push_device: found(true),
  });
  const saved = await ask("PUT", { body: device });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.calls[0].args, {
    p_user_id: member,
    p_session_id: memberSession,
    p_address: address,
    p_secrets: { p256dh, auth },
    p_language: "tr",
  });

  for (const [change, code] of [
    [{ address: "https://intern.example/hook" }, "unknown_push_service"],
    [{ address: undefined }, "unknown_push_service"],
    [{ p256dh: "short" }],
    [{ auth: 1 }],
    [{ language: "xx" }],
  ]) {
    const answer = await ask("PUT", { body: { ...device, ...change } });
    assert.deepEqual([answer.status, answer.calls], [400, []]);
    if (code) assert.equal(answer.code, code);
  }

  // Signed out in the meantime.
  const late = open("notifications/device", {
    bluedeck_register_push_device: found(false),
  });
  assert.equal((await late("PUT", { body: device })).status, 401);

  const removed = await ask("DELETE");
  assert.deepEqual(removed.calls, [
    {
      name: "bluedeck_forget_push_device",
      args: { p_user_id: member, p_session_id: memberSession },
    },
  ]);
});

test("a saved search is kept the way the job page writes it", async () => {
  const ask = open("job-alerts", {
    bluedeck_save_job_alert: found({ ok: true, id: alertId }),
  });
  const saved = await ask("POST", {
    body: { search: "location=Göcek&position=Chef&sort=start_soonest" },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.calls[0].args.p_user_id, member);
  const { search } = saved.alert;
  assert.equal(saved.calls[0].args.p_search, search);
  assert.deepEqual(
    [...new URLSearchParams(search)],
    [
      ["position", "Chef"],
      ["location", "Göcek"],
    ],
  );
  // Every job post.
  assert.equal((await ask("POST", { body: { search: "" } })).alert.search, "");

  for (const search of ["position=Pirate", "salaryMin=5", undefined, 7]) {
    const answer = await ask("POST", { body: { search } });
    assert.deepEqual([answer.status, answer.calls], [400, []], String(search));
  }

  const full = open("job-alerts", {
    bluedeck_save_job_alert: found({ ok: false, reason: "too_many" }),
  });
  const refusedOne = await full("POST", { body: { search: "" } });
  assert.deepEqual([refusedOne.status, refusedOne.code], [409, "too_many"]);
});

test("a member removes only the own saved search", async () => {
  const ask = open("job-alerts/[alertId]");
  const removed = await ask("DELETE", {}, { alertId });
  assert.deepEqual(removed.calls[0].args, {
    p_user_id: member,
    p_alert_id: alertId,
  });
  const wrong = await ask("DELETE", {}, { alertId: "../1" });
  assert.deepEqual([wrong.status, wrong.calls], [400, []]);
});

test("the key for e-mails is kept only once an e-mail has arrived with it", async (t) => {
  quiet(t);
  const key = "xkeysib-0123456789abcdef0123456789";
  const mails = [];
  let answer = () => new Response(null, { status: 201 });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    mails.push({ url, key: options.headers["api-key"], ...options });
    return answer();
  });
  const path = "admin/mail-service";
  const ask = open(
    path,
    { bluedeck_read_delivery_keys: found({ mailKey: key }) },
    administrator,
  );

  const state = await ask("GET");
  assert.deepEqual([state.status, state.active], [200, true]);
  assert.doesNotMatch(JSON.stringify(state), /xkeysib/);

  const saved = await ask("PUT", {
    body: { key: ` ${key}\n`, language: "tr" },
  });
  assert.deepEqual([saved.status, saved.active], [200, true]);
  assert.deepEqual(saved.calls[0].args, {
    p_admin_user_id: member,
    p_key: key,
  });
  // The trial goes to nobody but the administrator.
  assert.equal(mails.length, 1);
  assert.equal(mails[0].url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(mails[0].key, key);
  assert.deepEqual(JSON.parse(mails[0].body).to, [
    { email: "member@example.invalid" },
  ]);

  answer = () => Response.json({ message: "Key not found" }, { status: 401 });
  const wrong = await ask("PUT", { body: { key, language: "tr" } });
  assert.deepEqual(
    [wrong.status, wrong.code, wrong.error, wrong.calls],
    [400, "mail_refused", "Key not found", []],
  );
  answer = () => {
    throw new Error("no connection");
  };
  const silent = await ask("PUT", { body: { key, language: "tr" } });
  assert.deepEqual(
    [silent.status, silent.code, silent.error, silent.calls],
    [503, "mail_not_sent", "The mail service did not answer.", []],
  );

  mails.length = 0;
  for (const body of [
    { key: "short", language: "tr" },
    { key: `${key} ${key}`, language: "tr" },
    { key, language: "xx" },
    { language: "tr" },
  ]) {
    const refusal = await ask("PUT", { body });
    assert.deepEqual([refusal.status, refusal.calls], [400, []]);
  }
  assert.equal(mails.length, 0);

  const stopped = await ask("DELETE");
  assert.deepEqual(
    [stopped.active, stopped.calls[0].args.p_key],
    [false, null],
  );

  // Anybody else is turned away before anything happens.
  const stranger = open(path);
  for (const method of ["GET", "PUT", "DELETE"]) {
    const denied = await stranger(
      method,
      method === "PUT" ? { body: { key, language: "tr" } } : {},
    );
    assert.deepEqual(
      [denied.status, denied.code, denied.calls],
      [403, "administrator_only", []],
    );
  }
  assert.equal(mails.length, 0);
});
