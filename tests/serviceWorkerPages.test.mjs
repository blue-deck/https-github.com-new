import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext } from "node:vm";
import { deviceStores, site } from "./helpers/device.mjs";

const script = readFileSync(
  new URL("../public/sw.js", import.meta.url),
  "utf8",
);
const offline = () => Promise.reject(new TypeError("Failed to fetch"));
const never = () => new Promise(() => {});

/**
 * The service worker of a device that keeps these pages and files, each as
 * address → text. `answer(address)` is the network and `saving` what the open
 * page says when it is asked; change both at any time.
 */
async function device({ pages, files = {}, answer, saving = false } = {}) {
  const made = {
    answer,
    saving,
    asked: [],
    waits: [],
    questions: 0,
    now: 1e12,
  };
  const fetch = async (request) => {
    made.asked.push(request.url.slice(site.length));
    return made.answer(request.url.slice(site.length));
  };
  const caches = deviceStores(fetch);
  for (const [name, kept] of [
    ["bluedeck-pages", pages],
    ["bluedeck-files", files],
  ]) {
    if (!kept) continue;
    const store = await caches.open(name);
    for (const [address, text] of Object.entries(kept)) {
      await store.put(address, new Response(text));
    }
  }
  const listeners = {};
  runInContext(
    script,
    createContext({
      self: {
        location: new URL(site),
        addEventListener: (name, listener) => (listeners[name] = listener),
        skipWaiting() {},
        clients: {
          claim: async () => {},
          get: async (id) =>
            id === "open page"
              ? {
                  postMessage({ type }, [port]) {
                    assert.equal(type, "saving");
                    made.questions += 1;
                    port.postMessage(made.saving);
                  },
                }
              : undefined,
        },
        registration: {},
      },
      Date: { now: () => made.now },
      MessageChannel: function () {
        const [port1, port2] = [{}, {}];
        port2.postMessage = (data) => port1.onmessage({ data });
        return { port1, port2 };
      },
      URL,
      Response: class extends Response {
        // Node wants a whole address; a browser knows where it is.
        static redirect = (address, status) =>
          new Response(null, { status, headers: { Location: address } });
      },
      caches,
      fetch,
      // Nobody has to wait for a network that does not answer.
      setTimeout(work, wait) {
        made.waits.push(wait);
        return setTimeout(work, 5);
      },
    }),
  );
  /** What the browser gets; null when the worker leaves it alone. */
  const ask = async (address, { mode = "no-cors", ...request } = {}) => {
    let answered = null;
    const later = [];
    listeners.fetch({
      request: {
        method: "GET",
        ...request,
        mode,
        url: new URL(address, site).href,
        headers: new Headers(request.headers),
      },
      clientId: "open page",
      preloadResponse: Promise.resolve(request.preload),
      respondWith: (promise) => (answered = promise),
      waitUntil: (promise) => later.push(promise),
    });
    if (!answered) return null;
    const answer = await answered;
    await Promise.race([
      Promise.all(later),
      new Promise((resolve) => setTimeout(resolve, 10)),
    ]);
    return answer;
  };
  return Object.assign(made, {
    caches,
    stores: caches.stores,
    ask,
    open: (address, request) => ask(address, { ...request, mode: "navigate" }),
    /** The page was replaced by a newer worker. */
    async activate() {
      let work;
      listeners.activate({ waitUntil: (promise) => (work = promise) });
      await work;
    },
    kept: (name) =>
      [...(caches.stores.get(name)?.keys() || [])].map((url) =>
        url.slice(site.length),
      ),
  });
}

const text = async (answer) => (await answer).text();

/** Waits until the open page has been asked this often. */
async function asked(here, times) {
  for (let i = 0; i < 200 && here.questions < times; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.ok(here.questions >= times, `asked ${here.questions} times`);
}

test("with a connection every page comes from BlueDeck itself", async () => {
  const here = await device({
    pages: { "/yachts": "kept" },
    answer: () => new Response("new"),
  });
  assert.equal(await text(here.open("/yachts")), "new");
  assert.equal(await text(here.open("/jobs")), "new");
  // The browser may have begun to load it already.
  const preload = new Response("early");
  assert.equal(await text(here.open("/yachts", { preload })), "early");
  assert.equal(here.asked.length, 2);
});

test("without a connection the kept page opens with all it needs", async () => {
  const logo = "/_next/image?url=%2Flogo.png&w=384&q=75";
  const here = await device({
    pages: { "/yachts": "kept" },
    files: { "/_next/static/chunks/a.js": "code", [logo]: "logo" },
    answer: offline,
  });
  // What stands behind the question mark is for the page to read.
  assert.equal(await text(here.open("/yachts?tab=waiting")), "kept");
  assert.equal(await text(here.ask("/_next/static/chunks/a.js")), "code");
  assert.equal(await text(here.ask(logo)), "logo");
});

test("a server in trouble does not take the page away", async () => {
  const here = await device({
    pages: { "/yachts": "kept" },
    answer: () => new Response("Bad gateway", { status: 502 }),
  });
  assert.equal(await text(here.open("/yachts")), "kept");
  const other = await here.open("/jobs");
  assert.equal(other.status, 502);
  // Somebody without access, or a page that is gone, is a clear answer.
  here.answer = () => new Response("Gone", { status: 404 });
  assert.equal(await text(here.open("/yachts")), "Gone");
});

test("a network that does not answer keeps nobody waiting twice", async () => {
  const here = await device({
    pages: { "/yachts": "kept", "/messages": "kept too" },
    answer: never,
  });
  assert.equal(await text(here.open("/yachts")), "kept");
  assert.equal(await text(here.open("/messages")), "kept too");
  assert.deepEqual(here.waits, [6_000, 1_500]);
  // It is back.
  here.answer = () => new Response("new");
  await here.open("/yachts");
  await here.open("/yachts");
  assert.deepEqual(here.waits.slice(2), [1_500, 6_000]);
});

test("moving on inside BlueDeck ends in the kept page as well", async () => {
  const here = await device({ pages: { "/yachts": "kept" }, answer: never });
  const headers = { RSC: "1" };
  // Next.js takes this for a lost connection and opens the page itself.
  const part = await here.ask("/yachts?_rsc=1", { headers });
  assert.equal(part.type, "error");
  assert.equal(await text(here.open("/yachts")), "kept");
  // In between the page was asked whether it is saving something.
  assert.deepEqual(here.waits, [6_000, 500, 1_500]);

  here.answer = () => new Response("part");
  assert.equal(await text(here.ask("/jobs?_rsc=1", { headers })), "part");
  assert.equal(await text(here.ask("/yachts?_rsc=1", { headers })), "part");
  // What is only loaded ahead has time.
  const ahead = { headers: { ...headers, "Next-Router-Prefetch": "1" } };
  assert.equal(await here.ask("/yachts?_rsc=1", ahead), null);
});

test("nothing that is being saved is broken off by a slow page", async () => {
  const here = await device({
    pages: { "/yachts": "kept" },
    answer: never,
    saving: true,
  });
  const headers = { RSC: "1" };
  let arrive;
  here.answer = () => new Promise((resolve) => (arrive = resolve));
  const part = here.ask("/yachts?_rsc=1", { headers });
  await asked(here, 3);
  arrive(new Response("part"));
  assert.equal(await text(part), "part");

  // As soon as it is saved, the kept page may open.
  const slow = here.ask("/yachts?_rsc=1", { headers });
  await asked(here, 5);
  here.saving = false;
  assert.equal((await slow).type, "error");
});

test("a network that is only a little late is waited for again", async () => {
  const here = await device({ pages: { "/yachts": "kept" }, answer: never });
  await here.open("/yachts");
  // The next page takes longer than the short patience, but not very long.
  let arrive;
  here.answer = () => new Promise((resolve) => (arrive = resolve));
  assert.equal(await text(here.open("/yachts")), "kept");
  here.now += 2_000;
  arrive(new Response("new"));
  await new Promise((next) => setTimeout(next, 1));
  here.answer = () => new Response("new");
  assert.equal(await text(here.open("/yachts")), "new");
  assert.deepEqual(here.waits, [6_000, 1_500, 6_000]);

  // One that takes far too long changes nothing.
  here.answer = never;
  await here.open("/yachts");
  here.answer = () => new Promise((resolve) => (arrive = resolve));
  await here.open("/yachts");
  here.now += 20_000;
  arrive(new Response("new"));
  await new Promise((next) => setTimeout(next, 1));
  await here.open("/yachts");
  assert.deepEqual(here.waits.slice(3), [6_000, 1_500, 1_500]);
});

test("a device that cannot read its own store still has the network", async () => {
  const here = await device({ answer: () => new Response("new") });
  const broken = () => Promise.reject(new Error("Internal error"));
  Object.assign(here.caches, { match: broken, has: broken, open: broken });
  const headers = { RSC: "1" };
  for (const answer of [
    here.open("/dashboard"),
    here.open("/jobs"),
    here.ask("/jobs?_rsc=1", { headers }),
    here.ask("/_next/static/chunks/a.js"),
    here.ask("/_next/image?url=%2Flogo.png&w=384&q=75"),
  ]) {
    assert.equal(await text(answer), "new");
  }
  here.answer = offline;
  assert.equal((await here.open("/dashboard")).status, 503);
});

test("a page that was never open here says so", async () => {
  const here = await device({
    pages: { "/dashboard": "kept" },
    answer: offline,
  });
  const page = await here.open("/yachts/1/crew");
  assert.equal(page.status, 503);
  assert.match(page.headers.get("content-type"), /^text\/html/);
  const html = await page.text();
  assert.match(html, /No connection/);
  assert.match(html, /data-tr="Bağlantı yok"/);
  assert.match(html, /<a href="\/dashboard"/);
  // Whoever types the plain address wants to get to work.
  const start = await here.open("/");
  assert.equal(start.status, 302);
  assert.equal(start.headers.get("location"), "/dashboard");

  const visitor = await device({ answer: offline });
  const first = await visitor.open("/");
  assert.equal(first.status, 503);
  assert.doesNotMatch(await first.text(), /<a /);
});

test("that page opens by itself and speaks the language of the device", async () => {
  const here = await device({ answer: offline });
  const page = await here.open("/dashboard");
  assert.match(
    page.headers.get("content-security-policy"),
    /connect-src 'self'/,
  );
  const [, program] = (await page.text()).match(/<script>([\s\S]*)<\/script>/);

  /** The page in a browser: what it shows, asks for and does. */
  const open = ({ chosen = null, speaks = "en-GB", answers = [] } = {}) => {
    const did = [];
    const waits = [];
    const part = {
      textContent: "No connection",
      dataset: { tr: "Bağlantı yok" },
    };
    const root = { lang: "en" };
    const button = {};
    const document = {
      visibilityState: "visible",
      documentElement: root,
      querySelector: () => button,
      querySelectorAll: () => [part],
    };
    runInContext(
      program,
      createContext({
        document,
        navigator: { language: speaks },
        localStorage: {
          getItem() {
            if (chosen instanceof Error) throw chosen;
            return chosen;
          },
        },
        location: {
          href: `${site}/dashboard`,
          reload: () => did.push("reload"),
        },
        addEventListener: (name, listener) => did.push([name, listener]),
        setTimeout: (work, time) => waits.push([work, time]),
        fetch: async (address, { method }) => {
          did.push(`${method} ${address.slice(site.length)}`);
          const status = answers.shift();
          if (!status) throw new TypeError("Failed to fetch");
          return { status };
        },
      }),
    );
    const [[heard, again]] = did.splice(0);
    assert.equal(heard, "online");
    return {
      did,
      button,
      again,
      document,
      says: () => [root.lang, part.textContent],
      async wait() {
        const [[work, time]] = waits.splice(0);
        assert.equal(time, 15_000);
        work();
        await new Promise(setImmediate);
      },
    };
  };

  assert.deepEqual(open().says(), ["en", "No connection"]);
  assert.deepEqual(open({ speaks: "tr-TR" }).says(), ["tr", "Bağlantı yok"]);
  assert.deepEqual(open({ chosen: "tr" }).says(), ["tr", "Bağlantı yok"]);
  const english = open({ chosen: "en", speaks: "tr-TR" });
  assert.deepEqual(english.says(), ["en", "No connection"]);
  const blocked = open({ chosen: new Error("blocked"), speaks: "tr" });
  assert.deepEqual(blocked.says(), ["tr", "Bağlantı yok"]);

  // The device believes to be connected all the time, so nothing tells it.
  const { did, document, wait } = open({ answers: [0, 503, 200] });
  await wait();
  await wait();
  document.visibilityState = "hidden";
  await wait();
  assert.deepEqual(did, ["HEAD /dashboard", "HEAD /dashboard"]);
  document.visibilityState = "visible";
  await wait();
  assert.deepEqual(did.slice(2), ["HEAD /dashboard", "reload"]);
});

test("the program is kept only where pages are kept", async () => {
  const file = "/_next/static/chunks/b.js";
  const answer = () => new Response("code");
  const visitor = await device({ answer });
  await visitor.ask(file);
  assert.deepEqual(visitor.kept("bluedeck-files"), []);

  const member = await device({ pages: { "/yachts": "kept" }, answer });
  assert.equal(await text(member.ask(file)), "code");
  assert.deepEqual(member.kept("bluedeck-files"), [file]);
  // The same name always means the same file.
  await member.ask(file);
  assert.equal(member.asked.length, 1);

  member.answer = () => new Response("", { status: 404 });
  await member.ask("/_next/static/chunks/c.js");
  assert.deepEqual(member.kept("bluedeck-files"), [file]);
});

test("the logo is kept like the program, a film is left alone", async () => {
  const logo = "/media/bluedeck-logo.webp";
  const here = await device({
    pages: { "/yachts": "kept" },
    answer: () => new Response("logo"),
  });
  const image = { destination: "image" };
  assert.equal(await text(here.ask(logo, image)), "logo");
  here.answer = offline;
  assert.equal(await text(here.ask(logo, image)), "logo");
  assert.equal(here.asked.length, 1);
  // A film comes in pieces, which the store cannot give.
  assert.equal(await here.ask("/media/a.mp4", { destination: "video" }), null);
});

test("a picture of BlueDeck is there at once and renewed for the next time", async () => {
  const logo = "/_next/image?url=%2Flogo.png&w=384&q=75";
  const here = await device({
    pages: { "/yachts": "kept" },
    answer: () => new Response("logo"),
  });
  assert.equal(await text(here.ask(logo)), "logo");
  here.answer = () => new Response("new logo");
  assert.equal(await text(here.ask(logo)), "logo");
  assert.equal(await text(here.ask(logo)), "new logo");
  // Photos of members and of the blog are not ours to keep.
  assert.equal(
    await here.ask("/_next/image?url=https%3A%2F%2Fx.example%2Fa.jpg&w=384"),
    null,
  );
});

test("nothing private passes through", async () => {
  const here = await device({
    pages: { "/yachts": "kept" },
    answer: () => new Response("private"),
  });
  assert.equal(await here.ask("/api/yachts"), null);
  assert.equal(await here.ask("/api/yachts", { method: "POST" }), null);
  assert.equal(
    await here.ask("https://example.supabase.co/storage/v1/object/sign/a"),
    null,
  );
  assert.deepEqual(here.asked, []);
});

test("the store of the worker before this one goes", async () => {
  const here = await device({ pages: { "/yachts": "kept" } });
  here.stores.set("bluedeck-yachtos-shell-v7", new Map());
  await here.activate();
  assert.deepEqual([...here.stores.keys()].sort(), [
    "bluedeck-files",
    "bluedeck-pages",
  ]);
});
