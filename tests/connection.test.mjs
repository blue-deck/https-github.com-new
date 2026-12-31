import assert from "node:assert/strict";
import test from "node:test";
import { mert, openDevice, settle } from "./helpers/device.mjs";
import { readable } from "./helpers/drawing.mjs";
import { loadModule } from "./helpers/loadModule.mjs";
import { renderToStaticMarkup } from "react-dom/server";

/** The part of BlueDeck that stands between the pages and the device. */
function bridge(t, { language = "en", screen = {}, inApp, ...given } = {}) {
  const device = openDevice(t, given);
  const saving = loadModule("app/lib/saving.ts");
  const did = [];
  if (inApp) {
    const postMessage = async ({ ask }) => void did.push(`app: ${ask}`);
    window.webkit = { messageHandlers: { bluedeck: { postMessage } } };
  }
  const { PlatformBridge, show } = device.open(
    "app/components/PlatformBridge.tsx",
    {
      "next/navigation": { usePathname: () => device.page },
      "app/components/LanguageProvider.tsx": {
        useLanguage: () => ({ language }),
      },
      "app/lib/memberApi.ts": {
        askToLogIn: () => did.push("log in"),
        confirmShownData: () => did.push("confirm"),
        useAgeOfScreen: () => ({
          loadedAt: 0,
          unconfirmedSince: 0,
          isFault: false,
          ...screen,
        }),
      },
      "app/lib/saving.ts": saving,
      "app/[lang]/messages/outbox.ts": {
        resumeSending: () => did.push("send"),
      },
      "app/[lang]/messages/unsent.ts": {
        tidyUnsent: (user) => did.push(`tidy ${user}`),
      },
    },
  );
  const open = show(() => PlatformBridge());
  return {
    device,
    did,
    saving,
    open,
    /** What the note at the bottom says. */
    note() {
      const { now } = show(() => open.now.type());
      return now ? readable(renderToStaticMarkup(now)) : "";
    },
  };
}

test("the worker learns whether something is being saved", async (t) => {
  const { device, saving } = bridge(t);
  const asked = () => {
    const answers = [];
    const ports = [{ postMessage: (answer) => answers.push(answer) }];
    device.tell("message", { data: { type: "saving" }, ports });
    device.tell("message", { data: { type: "news" }, ports });
    return answers;
  };
  assert.deepEqual(asked(), [false]);
  let arrive;
  const work = saving.whileSaving(new Promise((resolve) => (arrive = resolve)));
  assert.deepEqual(asked(), [true]);
  arrive("saved");
  assert.equal(await work, "saved");
  assert.deepEqual(asked(), [false]);
  await assert.rejects(saving.whileSaving(Promise.reject(new Error("lost"))));
  assert.deepEqual(asked(), [false]);
});

test("every change of a member counts as saving, and no question does", async (t) => {
  const device = openDevice(t);
  const saving = loadModule("app/lib/saving.ts");
  const { memberApi } = device.open("app/lib/memberApi.ts", {
    "app/lib/saving.ts": saving,
  });
  for (const [method, counts] of [
    ["GET", false],
    ["POST", true],
    ["PATCH", true],
    ["DELETE", true],
  ]) {
    let arrive;
    device.answer = () => new Promise((resolve) => (arrive = resolve));
    const answer = memberApi("/api/yachts", { method });
    await settle();
    assert.equal(saving.isSaving(), counts, method);
    arrive(Response.json({ ok: true }));
    await answer;
    assert.equal(saving.isSaving(), false, method);
  }
});

test("what was not sent goes again as soon as it can", (t) => {
  const { device, did, open } = bridge(t);
  assert.deepEqual(did, [`tidy ${mert}`, "send"]);
  device.tell("online");
  device.visible = false;
  device.tell("visibilitychange");
  device.visible = true;
  device.tell("visibilitychange");
  assert.deepEqual(did.slice(2), ["send", "send"]);
  open.leave();
  device.tell("online");
  assert.equal(did.length, 4);
});

test("a visitor and a page for everybody send nothing", (t) => {
  const visitor = bridge(t, { user: "", page: "/jobs" });
  assert.deepEqual(visitor.did, ["tidy "]);
  const onPublicPage = bridge(t, { page: "/jobs" });
  assert.deepEqual(onPublicPage.did, [`tidy ${mert}`]);
});

test("a page for members leads whoever is not logged in to the login", (t) => {
  assert.deepEqual(bridge(t, { user: "" }).did, ["log in", "tidy "]);

  // The session can also end while the page is open.
  const { device, did } = bridge(t, { page: "/messages" });
  assert.ok(!did.includes("log in"));
  device.signIn("");
  assert.deepEqual(did.slice(2), ["log in", "tidy "]);

  const readsJobs = bridge(t, { page: "/jobs" });
  readsJobs.device.signIn("");
  assert.ok(!readsJobs.did.includes("log in"));
});

test("the app shows the first page that stays, not the way to the login", (t) => {
  const says = (given) => bridge(t, { inApp: true, ...given }).did;
  assert.deepEqual(says({}), ["app: ready", `tidy ${mert}`, "send"]);
  assert.deepEqual(says({ user: "", page: "/login" }), ["app: ready", "tidy "]);
  assert.deepEqual(says({ user: "" }), ["log in", "tidy "]);

  // Back to a page that the phone still had in its memory.
  const { device, did } = bridge(t, { inApp: true });
  const before = did.length;
  device.tell("pageshow", { persisted: true });
  assert.deepEqual(did.slice(before), ["app: ready"]);
});

test("the note says whether it is the connection or BlueDeck", (t) => {
  const earlier = Date.now() - 60_000;
  const says = (given) => bridge(t, given).note();
  assert.equal(says({}), "");
  const waits = { loadedAt: earlier, unconfirmedSince: earlier };
  assert.match(
    says({ screen: waits }),
    /^Weak connection Last updated: Today /,
  );
  assert.match(
    says({ screen: { ...waits, isFault: true } }),
    /^Cannot be updated right now Last updated: Today /,
  );
  assert.match(
    says({ language: "tr", screen: { ...waits, isFault: true } }),
    /^Şu an güncellenemiyor Son güncelleme: Bugün /,
  );
  assert.match(
    says({ offline: true, screen: { ...waits, isFault: true } }),
    /^Offline Last updated: Today /,
  );
  assert.equal(
    says({ language: "tr", offline: true }),
    "Çevrimdışı Bağlantı gelince devam edebilirsiniz.",
  );
});
