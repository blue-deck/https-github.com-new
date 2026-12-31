import assert from "node:assert/strict";
import test from "node:test";
import { elif, mert, openDevice, settle } from "./helpers/device.mjs";

const address = "/api/yachts";
const yachts = (...names) => Response.json({ ok: true, yachts: names });
const refused = (status, code = "") =>
  Response.json({ ok: false, error: "No.", code }, { status });

/** What a page shows about the yachts: the names and how sure that is. */
const shown = ({ now }) => ({
  yachts: now.data?.yachts ?? null,
  old: now.old,
  loading: now.loading,
  error: now.error?.code ?? null,
});

const opened = (t, given) => {
  const device = openDevice(t, { answer: () => yachts("Aurora"), ...given });
  /** BlueDeck is opened (again) and shows the yachts. */
  const visit = (path = address, options) => {
    const api = device.open("app/lib/memberApi.ts");
    const { useMemberData, useAgeOfScreen, show } = api;
    const open = () => show(() => useMemberData(path, options));
    return { api, open, page: open(), age: show(() => useAgeOfScreen()) };
  };
  return { device, visit };
};

test("a page that was seen before opens without a connection", async (t) => {
  const { device, visit } = opened(t);
  await visit();
  await settle();

  device.offline = true;
  const { page, age } = visit();
  assert.equal(page.now.loading, true);
  await settle();
  assert.deepEqual(shown(page), {
    yachts: ["Aurora"],
    old: true,
    loading: false,
    error: "offline",
  });
  assert.ok(age.now.unconfirmedSince > 0);
  assert.equal(age.now.loadedAt, age.now.unconfirmedSince);

  // The connection is back.
  device.offline = false;
  device.answer = () => yachts("Aurora", "Poyraz");
  device.tell("online");
  await settle();
  assert.deepEqual(shown(page), {
    yachts: ["Aurora", "Poyraz"],
    old: false,
    loading: false,
    error: null,
  });
  assert.equal(age.now.unconfirmedSince, 0);
});

test("a page that broke over something old begins without it", async (t) => {
  const { device, visit } = opened(t);
  await visit();
  await settle();
  device.offline = true;
  const { api, open, page } = visit();
  await settle();
  assert.deepEqual(shown(page).yachts, ["Aurora"]);

  await api.forgetOldAnswers();
  const again = open();
  await settle();
  assert.deepEqual(shown(again), {
    yachts: null,
    old: false,
    loading: false,
    error: "offline",
  });
  assert.deepEqual(
    device.kept().filter(([name]) => name.startsWith("bluedeck-answers")),
    [],
  );
});

test("a pass that ran out at sea keeps nobody waiting", async (t) => {
  const { device, visit } = opened(t);
  await visit();
  await settle();
  device.offline = true;
  device.expiresAt = Date.now() - 1_000;
  device.requests.length = 0;
  const { page } = visit();
  await settle();
  assert.deepEqual(shown(page).yachts, ["Aurora"]);
  assert.deepEqual(device.requests, []);
  assert.deepEqual(device.visited, [], "nobody has to sign in again");
});

test("on a slow connection the last known state comes after five seconds", async (t) => {
  const { device, visit } = opened(t);
  await visit();
  await settle();

  t.mock.timers.enable({ apis: ["setTimeout"] });
  let arrive;
  device.answer = () => new Promise((resolve) => (arrive = resolve));
  const { page } = visit();
  await settle();
  t.mock.timers.tick(4_999);
  await settle();
  assert.equal(page.now.loading, true);
  t.mock.timers.tick(1);
  await settle();
  assert.deepEqual(shown(page), {
    yachts: ["Aurora"],
    old: true,
    loading: false,
    error: null,
  });

  arrive(yachts("Poyraz"));
  await settle();
  assert.deepEqual(shown(page).yachts, ["Poyraz"]);
  assert.equal(page.now.old, false);
});

test("a form that sends everything back waits for the values of today", async (t) => {
  const { device, visit } = opened(t);
  await visit();
  await settle();
  device.offline = true;
  const { page } = visit(address, { confirmed: true });
  await settle();
  assert.deepEqual(shown(page), {
    yachts: null,
    old: true,
    loading: false,
    error: "offline",
  });
  device.offline = false;
  device.tell("online");
  await settle();
  assert.deepEqual(shown(page).yachts, ["Aurora"]);
});

test("without anything kept a page says that it could not be loaded", async (t) => {
  const { visit } = opened(t, { offline: true });
  const { page, age } = visit();
  await settle();
  assert.deepEqual(shown(page), {
    yachts: null,
    old: false,
    loading: false,
    error: "offline",
  });
  assert.equal(age.now.loadedAt, 0);
});

test("a server in trouble does not empty the page", async (t) => {
  const { device, visit } = opened(t);
  await visit();
  await settle();
  device.answer = () => refused(500);
  const { page } = visit();
  await settle();
  assert.deepEqual(shown(page).yachts, ["Aurora"]);
  assert.equal(page.now.old, true);
});

test("what was taken away is not shown from memory", async (t) => {
  for (const status of [403, 404, 410]) {
    const { device, visit } = opened(t);
    await visit();
    await settle();
    device.answer = () => refused(status, "gone");
    const { page } = visit();
    await settle();
    assert.deepEqual(shown(page).yachts, null, String(status));
    assert.equal(page.now.error.status, status);

    // Also not later, when there is no connection.
    device.offline = true;
    const later = visit().page;
    await settle();
    assert.deepEqual(shown(later).yachts, null, String(status));
  }
});

test("another account sees nothing of the one before", async (t) => {
  const { device, visit } = opened(t);
  const { api, page } = visit();
  await settle();
  assert.deepEqual(shown(page).yachts, ["Aurora"]);

  device.answer = () => yachts("Poyraz");
  device.signIn(elif);
  assert.deepEqual(device.visited, ["reload"]);
  // Until the page is loaded anew it neither asks nor saves anything with the
  // pass of somebody else.
  const asked = device.requests.length;
  await page.now.reload();
  for (const method of ["GET", "POST"]) {
    const refusal = await api
      .memberApi(address, { method })
      .catch((error) => error);
    assert.equal(refusal.code, "another_account", method);
    assert.equal(refusal.message, api.anotherAccount);
  }
  assert.equal(device.requests.length, asked);
  page.leave();

  const theirs = visit().page;
  await settle();
  assert.deepEqual(shown(theirs).yachts, ["Poyraz"]);
  theirs.leave();

  device.offline = true;
  device.signIn(mert);
  const back = visit().page;
  await settle();
  assert.ok(!shown(back).yachts?.includes("Poyraz"));
});

test("an answer that comes after the logout is not shown", async (t) => {
  const { device, visit } = opened(t);
  const { page } = visit();
  await settle();
  let arrive;
  device.answer = () => new Promise((resolve) => (arrive = resolve));
  void page.now.reload();
  await settle();
  device.signIn("");
  assert.equal(page.now.data, undefined);
  arrive(yachts("Aurora", "Lodos"));
  await settle();
  assert.equal(page.now.data, undefined);
});

test("a shared computer asks for everything again", async (t) => {
  const { device, visit } = opened(t, { own: false });
  await visit();
  await settle();
  assert.deepEqual(device.kept(), []);
  device.offline = true;
  const { page } = visit();
  await settle();
  assert.deepEqual(shown(page).yachts, null);
});

test("what hardly ever changes is asked again only when it is not sure", async (t) => {
  const { device, visit } = opened(t);
  const seldom = { freshSeconds: 300 };
  const { open, page } = visit(address, seldom);
  await settle();
  assert.equal(device.requests.length, 1);

  // Another part of the page needs the same.
  open();
  device.tell("visibilitychange");
  await settle();
  assert.equal(device.requests.length, 1);
  page.leave();

  // From an earlier visit: the server has to confirm it.
  device.offline = true;
  const later = visit(address, seldom).page;
  await settle();
  assert.equal(later.now.old, true);
  device.offline = false;
  device.requests.length = 0;
  device.tell("online");
  await settle();
  assert.equal(device.requests.length, 1);
  assert.equal(later.now.old, false);
});

test("a change is on the screen at once and an older answer does not undo it", async (t) => {
  const { device, visit } = opened(t);
  const { page } = visit();
  await settle();
  let arrive;
  device.answer = () => new Promise((resolve) => (arrive = resolve));
  const loading = page.now.reload();
  await settle();
  page.now.change((current) => ({ ...current, yachts: ["Aurora II"] }));
  assert.deepEqual(shown(page).yachts, ["Aurora II"]);
  arrive(yachts("Aurora"));
  await loading;
  assert.deepEqual(shown(page).yachts, ["Aurora II"]);
});

test("an older answer that comes late does not replace the newer kept one", async (t) => {
  const { device, visit } = opened(t);
  let late;
  let asked = 0;
  device.answer = () =>
    (asked += 1) === 1
      ? new Promise((resolve) => (late = resolve))
      : yachts("Aurora II");
  const { api } = visit();
  await settle();
  // Something was saved in the meantime.
  api.refreshMemberData(address);
  await settle();
  late(yachts("Aurora"));
  await settle();
  device.offline = true;
  const { page } = visit();
  await settle();
  assert.deepEqual(shown(page).yachts, ["Aurora II"]);
});

test("only what is not confirmed is asked again, and only by an open page", async (t) => {
  const { device, visit } = opened(t);
  const other = "/api/messages";
  for (const path of [address, other]) await visit(path);
  await settle();

  // The list of yachts is in trouble; everything else works.
  device.answer = (path) => (path === address ? refused(500) : yachts());
  const { api, age } = visit();
  api.show(() => api.useMemberData(other));
  await settle();
  assert.ok(age.now.unconfirmedSince > 0);
  assert.equal(age.now.isFault, true, "the connection is fine");

  device.requests.length = 0;
  device.visible = false;
  api.confirmShownData();
  assert.deepEqual(device.requests, []);
  device.visible = true;
  api.confirmShownData();
  api.confirmShownData();
  await settle();
  assert.deepEqual(device.requests, [address]);

  device.answer = () => yachts("Aurora");
  api.confirmShownData();
  await settle();
  assert.equal(age.now.unconfirmedSince, 0);
  assert.equal(age.now.isFault, false);
  device.requests.length = 0;
  api.confirmShownData();
  assert.deepEqual(device.requests, []);
});
