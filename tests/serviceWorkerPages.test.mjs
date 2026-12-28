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
 * address → text. `answer(address)` is the network; change it at any time.
 */
async function device({ pages, files = {}, answer } = {}) {
  const made = { answer, asked: [], waits: [] };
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
        clients: { claim: async () => {} },
        registration: {},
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
  assert.deepEqual(here.waits, [6_000, 1_500]);

  here.answer = () => new Response("part");
  assert.equal(await text(here.ask("/jobs?_rsc=1", { headers })), "part");
  assert.equal(await text(here.ask("/yachts?_rsc=1", { headers })), "part");
  // What is only loaded ahead has time.
  const ahead = { headers: { ...headers, "Next-Router-Prefetch": "1" } };
  assert.equal(await here.ask("/yachts?_rsc=1", ahead), null);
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
