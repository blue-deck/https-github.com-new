import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { loadModule } from "./helpers/loadModule.mjs";

const mert = "11111111-1111-4111-8111-111111111111";
const elif = "22222222-2222-4222-8222-222222222222";
const day = 24 * 60 * 60 * 1_000;
const push = "https://fcm.googleapis.com/fcm/send";

/**
 * A phone with BlueDeck open. `load()` is what happens on every new page: the
 * code starts afresh, while the browser and its memory stay the same.
 */
function phone(
  t,
  { permission = "default", answer = "granted", ...more } = {},
) {
  const device = {
    permission,
    session: "s1",
    language: "tr",
    key: "AQID",
    subscription: null,
    subscribed: 0,
    offline: false,
    requests: [],
    memory: new Map(),
    userAgent: "Mozilla/5.0 (Linux; Android 16) Chrome/140",
    supported: true,
    standalone: false,
    /** The app for iPhone and iPad around the page. */
    app: null,
    apple: true,
    ...more,
  };
  const pushManager = {
    getSubscription: async () => device.subscription,
    async subscribe({ userVisibleOnly, applicationServerKey }) {
      assert.equal(userVisibleOnly, true);
      assert.equal(device.subscription, null, "one subscription at a time");
      device.subscribed += 1;
      const endpoint = `${push}/${device.subscribed}`;
      device.subscription = {
        endpoint,
        options: { applicationServerKey: applicationServerKey.buffer },
        toJSON: () => ({ endpoint, keys: { p256dh: "p", auth: "a" } }),
        async unsubscribe() {
          device.subscription = null;
        },
      };
      return device.subscription;
    },
  };
  const registration = { pushManager };
  const browser = {
    navigator: {
      userAgent: device.userAgent,
      maxTouchPoints: 5,
      ...(device.supported && {
        serviceWorker: {
          getRegistration: async () => registration,
          ready: Promise.resolve(registration),
        },
      }),
    },
    window: {
      matchMedia: () => ({ matches: device.standalone }),
      localStorage: {
        getItem: (name) => device.memory.get(name) ?? null,
        setItem: (name, value) => device.memory.set(name, value),
        removeItem: (name) => device.memory.delete(name),
      },
      ...(device.supported && { PushManager: {}, Notification: {} }),
      ...(device.app && {
        webkit: { messageHandlers: { bluedeck: device.app } },
      }),
    },
    Notification: {
      get permission() {
        return device.permission;
      },
      async requestPermission() {
        return (device.permission = answer);
      },
    },
  };
  for (const [name, value] of Object.entries(browser)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() =>
      before
        ? Object.defineProperty(globalThis, name, before)
        : delete globalThis[name],
    );
  }

  device.load = () => {
    const page = loadModule("app/lib/devicePush.ts", {
      react: { ...React, useSyncExternalStore: (_, now) => now() },
      "app/lib/supabase.ts": {
        supabase: {
          auth: {
            getSession: async () => ({
              data: { session: { access_token: device.session } },
            }),
          },
        },
      },
      "app/lib/webSessionInactivity.ts": {
        resolveWebSessionId: (token) => token,
      },
      "app/lib/languageStore.ts": { readLanguage: () => device.language },
      "app/lib/memberApi.ts": {
        async memberApi(address, { method = "GET", body } = {}) {
          assert.equal(address, "/api/notifications/device");
          if (device.offline) throw new Error("no connection");
          device.requests.push(body ? [method, body] : [method]);
          return { key: device.key, app: device.apple };
        },
        MemberApiError: class extends Error {},
      },
    });
    // Without React around it the hook is a plain question.
    const { useDevicePush: ask } = page;
    return { ...page, state: () => ask() };
  };
  /** Opens a page as this member and returns what the settings show. */
  device.visit = async (member) => {
    device.requests.length = 0;
    const page = device.load();
    assert.equal(page.state(), "checking");
    await page.keepDevicePush(member);
    return page.state();
  };
  return device;
}

test("nobody is asked before they want notifications", async (t) => {
  const device = phone(t);
  assert.equal(await device.visit(mert), "off");
  assert.deepEqual(device.requests, []);
  assert.equal(device.permission, "default");
});

test("a device that was switched on stays on quietly", async (t) => {
  const device = phone(t);
  const page = device.load();
  await page.keepDevicePush(mert);
  assert.equal(await page.turnOnDevicePush(), "on");
  assert.deepEqual(device.requests, [
    ["GET"],
    ["PUT", { address: `${push}/1`, p256dh: "p", auth: "a", language: "tr" }],
  ]);
  // Being signed out after two hours would end the notifications as well.
  assert.equal(device.memory.get("bluedeck.own-device"), "yes");

  // Page after page nothing has to be said again.
  assert.equal(await device.visit(mert), "on");
  assert.deepEqual(device.requests, []);

  // A new login, another language, an address the browser has changed, and
  // once a day so that BlueDeck knows the device is still in use.
  const told = async (language) => {
    assert.equal(await device.visit(mert), "on");
    assert.equal(device.requests.at(-1)[0], "PUT");
    assert.equal(device.requests.at(-1)[1].language, language);
    assert.equal(await device.visit(mert), "on");
    assert.deepEqual(device.requests, []);
  };
  device.session = "s2";
  await told("tr");
  device.language = "en";
  await told("en");
  device.subscription = null;
  await told("en");
  assert.equal(device.subscription.endpoint, `${push}/2`);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + day + 1_000 });
  await told("en");
});

test("somebody else on the same device does not get the notifications", async (t) => {
  const device = phone(t);
  const page = device.load();
  await page.keepDevicePush(mert);
  await page.turnOnDevicePush();

  assert.equal(await device.visit(elif), "off");
  assert.equal(device.subscription, null);
  assert.equal(device.memory.has("bluedeck.push"), false);
  assert.deepEqual(device.requests, []);
  // Coming back later, the first one decides anew.
  assert.equal(await device.visit(mert), "off");
});

test("switching off ends it here and on the server", async (t) => {
  const device = phone(t);
  const page = device.load();
  await page.keepDevicePush(mert);
  await page.turnOnDevicePush();
  device.requests.length = 0;
  await page.turnOffDevicePush();
  assert.equal(page.state(), "off");
  assert.deepEqual(device.requests, [["DELETE"]]);
  assert.equal(device.subscription, null);
  assert.equal(await device.visit(mert), "off");
});

test("signing out ends it here even when the server does not hear of it", async (t) => {
  const device = phone(t);
  const page = device.load();
  await page.keepDevicePush(mert);
  await page.turnOnDevicePush();

  device.offline = true;
  device.requests.length = 0;
  await loadModule("app/lib/deviceNews.ts").endDeviceNews();
  assert.equal(device.subscription, null);
  assert.deepEqual(device.requests, []);

  // The next login of the same person begins it again, of another one not.
  device.offline = false;
  device.session = "s2";
  assert.equal(await device.visit(mert), "on");
  assert.equal(device.subscription.endpoint, `${push}/2`);
  assert.equal(device.requests.at(-1)[1].address, `${push}/2`);
  await loadModule("app/lib/deviceNews.ts").endDeviceNews();
  assert.equal(await device.visit(elif), "off");
  assert.equal(device.subscription, null);
});

test("a browser that does not answer holds up nobody who signs out", async (t) => {
  const device = phone(t);
  navigator.serviceWorker.getRegistration = () => new Promise(() => {});
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let ended = false;
  const signOut = loadModule("app/lib/deviceNews.ts")
    .endDeviceNews()
    .then(() => (ended = true));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ended, false);
  t.mock.timers.tick(1_500);
  await signOut;
  assert.deepEqual(device.requests, []);
});

test("a refusal, also one from the settings of the browser, is respected", async (t) => {
  const device = phone(t, { answer: "denied" });
  const page = device.load();
  await page.keepDevicePush(mert);
  assert.equal(await page.turnOnDevicePush(), "blocked");
  assert.deepEqual(device.requests, []);
  assert.equal(await device.visit(mert), "blocked");
});

test("closing the question without an answer changes nothing", async (t) => {
  const device = phone(t, { answer: "default" });
  const page = device.load();
  await page.keepDevicePush(mert);
  assert.equal(await page.turnOnDevicePush(), "off");
  assert.deepEqual(device.requests, []);
});

test("without a connection the device stays as it was", async (t) => {
  const device = phone(t);
  const page = device.load();
  await page.keepDevicePush(mert);
  await page.turnOnDevicePush();
  device.session = "s2";
  device.offline = true;
  assert.equal(await device.visit(mert), "on");
  device.offline = false;
  assert.equal(await device.visit(mert), "on");
  assert.equal(device.requests.at(-1)[0], "PUT");
});

test("a subscription made with another key is renewed", async (t) => {
  const device = phone(t);
  const page = device.load();
  await page.keepDevicePush(mert);
  await page.turnOnDevicePush();
  await page.turnOnDevicePush();
  assert.equal(device.subscribed, 1);
  device.key = "BAUG";
  await page.turnOnDevicePush();
  assert.equal(device.subscribed, 2);
});

test("a device that cannot do it says why", async (t) => {
  const iPhone = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)";
  const iPad = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605";
  const state = (more) => phone(t, { supported: false, ...more }).visit(mert);
  assert.equal(await state({}), "unsupported");
  assert.equal(await state({ userAgent: iPhone }), "needs-install");
  assert.equal(await state({ userAgent: iPad }), "needs-install");
  assert.equal(
    await state({ userAgent: iPhone, standalone: true }),
    "unsupported",
  );
});

/** The app around the page: what it was asked, and what it answers. */
function iPhoneApp({ permission = "default", answer = "granted" } = {}) {
  const app = {
    permission,
    asked: [],
    token: 1,
    async postMessage({ ask, ...more }) {
      app.asked.push(ask);
      if (ask === "permission") {
        if (more.first && app.permission === "default") app.permission = answer;
        return app.permission;
      }
      if (ask === "address") {
        return { address: `apple/${app.token}`, p256dh: "p", auth: "a" };
      }
      return null;
    },
  };
  return app;
}
const inApp = (app, more) => ({
  app,
  supported: false,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)",
  ...more,
});

test("in the app an iPhone takes them in by itself", async (t) => {
  const app = iPhoneApp();
  const device = phone(t, inApp(app));
  assert.equal(await device.visit(mert), "off");
  assert.deepEqual(device.requests, []);
  assert.ok(!app.asked.includes("address"), "nobody has asked for it");

  const page = device.load();
  await page.keepDevicePush(mert);
  assert.equal(await page.turnOnDevicePush(), "on");
  assert.deepEqual(device.requests, [
    ["GET"],
    ["PUT", { address: "apple/1", p256dh: "p", auth: "a", language: "tr" }],
  ]);
  assert.equal(await device.visit(mert), "on");
  assert.deepEqual(device.requests, []);
  // Apple gives a device a new address now and then.
  app.token = 2;
  assert.equal(await device.visit(mert), "on");
  assert.equal(device.requests[0][1].address, "apple/2");

  app.asked.length = 0;
  await device.load().turnOffDevicePush();
  assert.ok(app.asked.includes("forget"));
  assert.equal(await device.visit(mert), "off");
});

test("the app does not ask in vain, and a refusal stays one", async (t) => {
  const app = iPhoneApp({ answer: "denied" });
  const device = phone(t, inApp(app, { apple: false }));
  const early = device.load();
  await early.keepDevicePush(mert);
  await assert.rejects(early.turnOnDevicePush());
  assert.equal(app.permission, "default", "the only question is still there");

  device.apple = true;
  const page = device.load();
  await page.keepDevicePush(mert);
  assert.equal(await page.turnOnDevicePush(), "blocked");
  assert.equal(await device.visit(mert), "blocked");
  // Allowed in the settings of the phone afterwards.
  app.permission = "granted";
  assert.equal(await device.visit(mert), "off");
});

test("an iPhone that does not answer keeps nobody waiting", async (t) => {
  const app = iPhoneApp({ permission: "granted" });
  const device = phone(t, inApp(app));
  const page = device.load();
  await page.keepDevicePush(mert);
  await page.turnOnDevicePush();

  t.mock.timers.enable({ apis: ["setTimeout"] });
  const answering = app.postMessage;
  app.postMessage = () => new Promise(() => {});
  /** Opens a page, and five seconds pass. */
  const open = async (member) => {
    const late = device.load();
    const looked = late.keepDevicePush(member);
    t.mock.timers.tick(4_999);
    await new Promise(setImmediate);
    assert.equal(late.state(), "checking");
    t.mock.timers.tick(1);
    await looked;
    return late.state();
  };
  // Nothing has changed as far as anybody knows.
  assert.equal(await open(mert), "on");
  assert.equal(await open(elif), "off");
  app.postMessage = answering;
  assert.equal(await device.visit(mert), "on");
});

test("signing out in the app leaves nothing on the screen", async (t) => {
  const app = iPhoneApp({ permission: "granted" });
  const device = phone(t, inApp(app));
  const page = device.load();
  await page.keepDevicePush(mert);
  await page.turnOnDevicePush();
  app.asked.length = 0;
  await loadModule("app/lib/deviceNews.ts").endDeviceNews();
  assert.deepEqual(app.asked.sort(), ["clear", "count", "forget"]);
  assert.equal(await device.visit(elif), "off");
});
