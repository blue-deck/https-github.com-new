import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext } from "node:vm";

const script = readFileSync(
  new URL("../public/sw.js", import.meta.url),
  "utf8",
);
const origin = "https://www.bluedeck.app";

/** A window of the member, as the service worker sees it. */
function page(path, change = {}) {
  const heard = [];
  const steps = [];
  return {
    url: `${origin}${path}`,
    visibilityState: "visible",
    focused: false,
    answers: true,
    heard,
    steps,
    async focus() {
      steps.push("focus");
    },
    async navigate(link) {
      steps.push(`navigate ${link}`);
    },
    postMessage(message, [port] = []) {
      heard.push({ ...message });
      if (port && this.answers) port.postMessage(true);
    },
    ...change,
  };
}

/** Runs the service worker with these windows open. */
function worker(windows = []) {
  const listeners = {};
  const shown = [];
  const opened = [];
  const badges = [];
  const self = {
    location: new URL(origin),
    navigator: { setAppBadge: async (count) => badges.push(count) },
    addEventListener: (name, listener) => (listeners[name] = listener),
    skipWaiting() {},
    clients: {
      matchAll: async () => windows,
      claim: async () => {},
      openWindow: async (link) => opened.push(link),
    },
    registration: {
      async showNotification(title, options) {
        // What a browser insists on.
        assert.ok(!options.renotify || options.tag);
        assert.ok(!(options.renotify && options.silent));
        const before = shown.findIndex(({ tag }) => tag === options.tag);
        if (before >= 0) shown.splice(before, 1);
        const entry = { title, ...options, data: { ...options.data } };
        entry.close = () => shown.splice(shown.indexOf(entry), 1);
        shown.push(entry);
      },
      getNotifications: async ({ tag }) =>
        shown.filter((entry) => entry.tag === tag),
    },
  };
  runInContext(
    script,
    createContext({
      self,
      URL,
      Response,
      MessageChannel: function () {
        const [port1, port2] = [{}, {}];
        port2.postMessage = (data) => port1.onmessage?.({ data });
        return { port1, port2 };
      },
      // Nobody has to wait two seconds for a page that does not answer.
      setTimeout: (work) => setTimeout(work, 1),
      caches: {},
      fetch: async () => new Response(),
    }),
  );
  const run = async (name, event) => {
    let work;
    listeners[name]({ ...event, waitUntil: (promise) => (work = promise) });
    await work;
  };
  return {
    shown,
    opened,
    badges,
    push: (content) =>
      run("push", {
        data:
          content === undefined ? null : { json: () => JSON.parse(content) },
      }),
    async tap(data) {
      let closed = false;
      await run("notificationclick", {
        notification: { data, close: () => (closed = true) },
      });
      assert.ok(closed);
    },
  };
}

const news = (change = {}) =>
  JSON.stringify({
    title: "Kaan Demir",
    body: "Yarın 09:00",
    link: "/messages/c1",
    tag: "/messages/c1",
    unread: 2,
    ...change,
  });

test("something new is shown, also when BlueDeck is closed", async () => {
  const device = worker();
  await device.push(news());
  await device.push(news({ body: "09:30 olsun" }));
  await device.push(news({ title: "Yeni başvuru", link: "/x", tag: "a:1" }));
  assert.deepEqual(
    device.shown.map(({ title, body, data }) => [title, body, data.link]),
    [
      ["Kaan Demir", "09:30 olsun", "/messages/c1"],
      ["Yeni başvuru", "Yarın 09:00", "/x"],
    ],
  );
  assert.ok(device.shown.every(({ silent }) => !silent));
  assert.match(device.shown[0].icon, /^\/app-icon-192\.png/);
  assert.match(device.shown[0].badge, /^\/app-badge-96\.png/);
  assert.deepEqual(device.badges, [2, 2, 2]);
});

test("whoever reads the conversation already is not disturbed", async () => {
  const reading = page("/messages/c1?from=list");
  const other = page("/jobs");
  const device = worker([reading, other]);
  await device.push(news());
  // The browser wants to see a notification, so it comes and goes silently.
  assert.deepEqual(device.shown, []);
  // Every open page fetches what is new.
  assert.deepEqual(reading.heard, [{ type: "news" }]);
  assert.deepEqual(other.heard, [{ type: "news" }]);

  // In the background nobody is reading.
  reading.visibilityState = "hidden";
  await device.push(news());
  assert.equal(device.shown.length, 1);
});

test("a broken or hostile message still leads only into BlueDeck", async () => {
  const device = worker();
  await device.push(undefined);
  await device.push("not json");
  assert.deepEqual(
    device.shown.map(({ title, data }) => [title, data.link]),
    [["BlueDeck", "/notifications"]],
  );
  for (const link of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    7,
  ]) {
    await device.push(news({ link, tag: String(link) }));
    assert.equal(device.shown.at(-1).data.link, "/notifications");
    await device.tap({ link });
    assert.equal(device.opened.at(-1), "/notifications");
  }
});

test("a tap opens the page in the window that is already there", async () => {
  const closed = worker();
  await closed.tap({ link: "/messages/c1" });
  assert.deepEqual(closed.opened, ["/messages/c1"]);

  const behind = page("/dashboard", { visibilityState: "hidden" });
  const front = page("/jobs", { focused: true });
  const device = worker([behind, front]);
  await device.tap({ link: "/messages/c1" });
  assert.deepEqual(device.opened, []);
  assert.deepEqual(front.heard, [{ type: "open", link: "/messages/c1" }]);
  // The page goes there by itself: unsaved work can speak up.
  assert.deepEqual(front.steps, ["focus"]);
  assert.deepEqual(behind.steps, []);

  // A picture or a CV in a tab of its own does not know what to do.
  const silent = page("/crew/1/cv", { answers: false });
  await worker([silent]).tap({ link: "/messages/c1" });
  assert.deepEqual(silent.steps, ["focus", "navigate /messages/c1"]);
});
