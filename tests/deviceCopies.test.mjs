import assert from "node:assert/strict";
import test from "node:test";
import { elif, mert, openDevice, settle, site } from "./helpers/device.mjs";

const day = 24 * 60 * 60 * 1_000;
const answersOf = (user) => `bluedeck-answers-${user}`;

/** A page as Next.js builds it, with the files it needs. */
const html = (build, files = ["app-1.js", "style-1.css"]) =>
  `<!DOCTYPE html><html lang="en" data-build="${build}"><head>${files
    .map((file) => `<script src="/_next/static/chunks/${file}"></script>`)
    .join("")}</head><body>BlueDeck</body></html>`;

/** The server: one build of BlueDeck and its files. */
const server = (build, files) => (address) =>
  new Response(
    address.startsWith("/_next/") ? "file" : html(build, files),
    address.startsWith("/_next/")
      ? undefined
      : { headers: { "Content-Encoding": "br", "Content-Length": "9" } },
  );

const opened = (t, given) => {
  const device = openDevice(t, { answer: server("build-1"), ...given });
  return { device, ...device.open("app/lib/deviceCopies.ts") };
};
const names = (device) => device.kept().map(([name]) => name);
const inStore = (device, name) => Object.fromEntries(device.kept())[name] || [];

test("an answer stays on the member's own device until they sign out", async (t) => {
  const { device, keepAnswer, keptAnswer, tidyCopies } = opened(t);
  await keepAnswer(mert, "/api/yachts", { yachts: ["M/Y Aurora"] });
  const kept = await keptAnswer(mert, "/api/yachts");
  assert.deepEqual(kept.data, { yachts: ["M/Y Aurora"] });
  assert.ok(Math.abs(Date.now() - kept.at) < 5_000);
  assert.equal(await keptAnswer(mert, "/api/messages"), null);

  await tidyCopies();
  assert.deepEqual(names(device), [answersOf(mert)]);
  device.signIn("");
  await tidyCopies();
  assert.deepEqual(names(device), []);
});

test("nothing stays on a shared computer", async (t) => {
  const { device, keepAnswer, keptAnswer, keepPage, tidyCopies } = opened(t, {
    own: false,
  });
  await keepAnswer(mert, "/api/yachts", { yachts: [] });
  await keepPage(mert, "/dashboard");
  assert.deepEqual(device.kept(), []);

  // The member changes their mind about this computer.
  device.own = true;
  await keepAnswer(mert, "/api/yachts", { yachts: [] });
  await keepPage(mert, "/dashboard");
  device.own = false;
  assert.equal(await keptAnswer(mert, "/api/yachts"), null);
  await tidyCopies();
  // Only the program itself is left; it says nothing about anybody.
  assert.deepEqual(names(device), ["bluedeck-files"]);
});

test("nobody sees what another account has left behind", async (t) => {
  const { device, keepAnswer, keptAnswer, keepPage, tidyCopies } = opened(t);
  await keepAnswer(mert, "/api/yachts", { yachts: ["M/Y Aurora"] });
  await keepPage(mert, "/yachts");
  device.signIn(elif);
  assert.equal(await keptAnswer(elif, "/api/yachts"), null);
  assert.equal(await keptAnswer(mert, "/api/yachts"), null);
  // An answer that was still on its way for the account before.
  await keepAnswer(mert, "/api/messages", { conversations: [] });
  await tidyCopies();
  assert.deepEqual(names(device).sort(), ["bluedeck-files", "bluedeck-pages"]);
});

test("whoever signs out while something is being kept keeps nothing", async (t) => {
  const { device, keepAnswer, keepPage } = opened(t);
  const answer = keepAnswer(mert, "/api/yachts", { yachts: [] });
  const page = keepPage(mert, "/yachts");
  device.signIn("");
  await Promise.all([answer, page]);
  assert.deepEqual(
    names(device).filter((name) => name !== "bluedeck-files"),
    [],
  );
});

test("answers about other people for the administrator are not kept", async (t) => {
  const { device, keepAnswer } = opened(t);
  await keepAnswer(mert, "/api/admin/reports", { reports: [] });
  await keepAnswer(mert, "/api/yachts", { text: "x".repeat(600_000) });
  assert.deepEqual(device.kept(), []);
});

test("what is older than a month is not shown any more and goes", async (t) => {
  const { device, keepAnswer, keptAnswer, tidyCopies } = opened(t);
  await keepAnswer(mert, "/api/yachts", { yachts: [] });
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 29 * day);
  await keepAnswer(mert, "/api/messages", { conversations: [] });
  await tidyCopies();
  assert.ok(await keptAnswer(mert, "/api/yachts"));
  t.mock.method(Date, "now", () => now + 31 * day);
  assert.equal(await keptAnswer(mert, "/api/yachts"), null);
  await tidyCopies();
  assert.deepEqual(inStore(device, answersOf(mert)), ["/api/messages"]);
});

test("only the newest hundred answers stay", async (t) => {
  const { device, keepAnswer } = opened(t);
  for (let i = 0; i < 105; i += 1) {
    await keepAnswer(mert, `/api/yachts/${i}`, { i });
  }
  // Seen again, so it is one of the newest.
  await keepAnswer(mert, "/api/yachts/5", { i: 5 });
  await keepAnswer(mert, "/api/yachts/105", { i: 105 });
  const kept = inStore(device, answersOf(mert));
  assert.equal(kept.length, 100);
  assert.ok(kept.includes("/api/yachts/5"));
  assert.ok(!kept.includes("/api/yachts/6"));
});

test("what was asked yesterday answers today as well", async (t) => {
  const { device, keepAnswer, keptAnswer, forgetAnswer } = opened(t);
  await keepAnswer(mert, "/api/yachts/1?today=2027-01-04", { yacht: "Aurora" });
  await keepAnswer(mert, "/api/yachts/1/log?month=2027-01", { month: 1 });
  const today = "/api/yachts/1?today=2027-01-05";
  assert.deepEqual((await keptAnswer(mert, today)).data, { yacht: "Aurora" });
  assert.equal(await keptAnswer(mert, "/api/yachts/1/log?month=2027-02"), null);
  await forgetAnswer(mert, today);
  assert.deepEqual(inStore(device, answersOf(mert)), [
    "/api/yachts/1/log?month=2027-01",
  ]);
});

test("what does not exist any more is forgotten", async (t) => {
  const { keepAnswer, keptAnswer, forgetAnswer } = opened(t);
  await keepAnswer(mert, "/api/yachts/1", { yacht: {} });
  await forgetAnswer(mert, "/api/yachts/1");
  assert.equal(await keptAnswer(mert, "/api/yachts/1"), null);
});

test("a page is kept with everything it needs, once for every build", async (t) => {
  const { device, keepPage } = opened(t, {
    loaded: [
      `${site}/_next/static/chunks/menu-1.js`,
      `${site}/api/yachts`,
      "https://example.supabase.co/_next/static/chunks/not-ours.js",
    ],
  });
  await keepPage(mert, "/yachts");
  assert.deepEqual(inStore(device, "bluedeck-pages"), ["/yachts"]);
  assert.deepEqual(inStore(device, "bluedeck-files").sort(), [
    "/_next/static/chunks/app-1.js",
    "/_next/static/chunks/menu-1.js",
    "/_next/static/chunks/style-1.css",
  ]);
  const page = device.stores.get("bluedeck-pages").get(`${site}/yachts`);
  // The text is stored unpacked.
  assert.equal(page.headers.get("Content-Encoding"), null);
  assert.equal(page.headers.get("Content-Length"), null);
  assert.equal(await page.clone().text(), html("build-1"));

  device.requests.length = 0;
  await keepPage(mert, "/yachts");
  assert.deepEqual(device.requests, []);

  // BlueDeck was renewed and this window opened again.
  device.build = "build-2";
  device.answer = server("build-2", ["app-2.js"]);
  device.loaded = [];
  await keepPage(mert, "/yachts");
  assert.deepEqual(device.requests, [
    "/yachts",
    "/_next/static/chunks/app-2.js",
  ]);
});

test("a window of the old build does not keep pages of the new one", async (t) => {
  const { device, keepPage } = opened(t, { answer: server("build-2") });
  await keepPage(mert, "/yachts");
  assert.deepEqual(device.kept(), []);
});

test("only pages of a member are kept, and only where they can be opened", async (t) => {
  const { device, keepPage } = opened(t);
  await keepPage(mert, "/jobs");
  await keepPage(mert, "/admin/reports");
  await keepPage("", "/dashboard");
  device.worker = false;
  await keepPage(mert, "/dashboard");
  assert.deepEqual(device.requests, []);

  device.worker = true;
  device.answer = () => new Response(html("build-1"), { status: 500 });
  await keepPage(mert, "/dashboard");
  assert.deepEqual(device.kept(), []);
});

test("a page without one of its files is not kept", async (t) => {
  const { device, keepPage } = opened(t, {
    answer: (address) =>
      address.endsWith(".css")
        ? new Response("", { status: 404 })
        : server("build-1")(address),
  });
  await assert.rejects(keepPage(mert, "/yachts"));
  assert.deepEqual(inStore(device, "bluedeck-pages"), []);
});

test("files that no kept page needs any more are cleared away", async (t) => {
  const many = Array.from({ length: 599 }, (_, i) => `old-${i}.js`);
  const { device, keepPage } = opened(t, { answer: server("build-1", many) });
  await keepPage(mert, "/yachts");
  assert.equal(inStore(device, "bluedeck-files").length, 599);

  device.build = "build-2";
  device.answer = server("build-2", ["app-2.js", "style-2.css"]);
  await keepPage(mert, "/yachts");
  await settle();
  assert.deepEqual(inStore(device, "bluedeck-files"), [
    "/_next/static/chunks/app-2.js",
    "/_next/static/chunks/style-2.css",
  ]);
});
