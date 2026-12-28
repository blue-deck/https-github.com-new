"use client";

import { isMemberPage } from "./memberPages";
import { isOwnDevice } from "./ownDevice";
import { signedInUser } from "./signedInUser";

/**
 * What stays on this device so that BlueDeck also opens without a connection:
 * the pages that were open last and what they showed. Only on the member's own
 * device, and only until they sign out. public/sw.js answers with a kept page
 * when the network does not.
 */
const pagesStore = "bluedeck-pages";
const answersStore = "bluedeck-answers";
/** The program itself, without anything personal; the worker adds to it. */
const filesStore = "bluedeck-files";

const mostPages = 60;
const mostAnswers = 100;
const mostFiles = 600;
const largestAnswer = 500_000;
const longestKept = 30 * 24 * 60 * 60 * 1_000;

const keptAtHeader = "X-Kept-At";
const buildHeader = "X-Build";

function keepsCopies(userId: string) {
  return (
    "caches" in window &&
    Boolean(userId) &&
    userId === signedInUser() &&
    isOwnDevice()
  );
}

/** Every account has a store of its own, so nobody sees another one's. */
function answersOf(userId: string) {
  return `${answersStore}-${userId}`;
}

export async function keepAnswer(
  userId: string,
  address: string,
  answer: unknown,
) {
  // Administrators read about other people, and not at sea.
  if (!keepsCopies(userId) || address.startsWith("/api/admin/")) return;
  const text = JSON.stringify(answer);
  if (text.length > largestAnswer) return;
  await keep(
    userId,
    answersOf(userId),
    address,
    new Response(text, { headers: { [keptAtHeader]: String(Date.now()) } }),
    mostAnswers,
  );
}

/** What this address answered last, and when. */
export async function keptAnswer(userId: string, address: string) {
  if (!keepsCopies(userId)) return null;
  const kept = await caches.match(address, { cacheName: answersOf(userId) });
  const at = Number(kept?.headers.get(keptAtHeader));
  if (!kept || Date.now() - at > longestKept) return null;
  return { data: (await kept.json()) as unknown, at };
}

/** The server says that this does not exist any more. */
export async function forgetAnswer(userId: string, address: string) {
  if (!keepsCopies(userId)) return;
  const store = await caches.open(answersOf(userId));
  await store.delete(address);
}

/**
 * Keeps a page of the member. The page itself says nothing personal; that is
 * in the answers. It stays the same until BlueDeck is renewed.
 */
export async function keepPage(userId: string, pathname: string) {
  if (
    !keepsCopies(userId) ||
    !isMemberPage(pathname) ||
    pathname.startsWith("/admin") ||
    !navigator.serviceWorker?.controller
  ) {
    return;
  }
  const build = document.documentElement.dataset.build || "";
  const kept = await caches.match(pathname, { cacheName: pagesStore });
  if (kept?.headers.get(buildHeader) === build) return;

  const answer = await fetch(pathname, { headers: { Accept: "text/html" } });
  const html = await answer.text();
  // This window belongs to the BlueDeck it began with. A renewed one has files
  // that nobody has loaded here yet.
  if (!answer.ok || answer.redirected || buildOf(html) !== build) return;
  const files = await caches.open(filesStore);
  await Promise.all(
    [...new Set([...filesOf(html), ...filesOfThisWindow()])].map(
      async (file) => {
        if (!(await files.match(file))) await files.add(file);
      },
    ),
  );
  const headers = new Headers(answer.headers);
  headers.delete("Content-Encoding");
  headers.delete("Content-Length");
  headers.set(buildHeader, build);
  await keep(
    userId,
    pagesStore,
    pathname,
    new Response(html, { headers }),
    mostPages,
  );
  await tidyFiles(files);
}

function buildOf(html: string) {
  return html.match(/<html[^>]* data-build="([^"]*)"/)?.[1] || "";
}

function filesOf(html: string) {
  return html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) || [];
}

/** Also what was loaded after the page, such as the menu of the account. */
function filesOfThisWindow() {
  const start = `${window.location.origin}/_next/static/`;
  return performance
    .getEntriesByType("resource")
    .filter(({ name }) => name.startsWith(start))
    .map(({ name }) => name.slice(window.location.origin.length));
}

/** Once in a while, only what the kept pages need stays. */
async function tidyFiles(files: Cache) {
  const all = await files.keys();
  if (all.length <= mostFiles) return;
  const pages = await caches.open(pagesStore);
  const needed = new Set(filesOfThisWindow());
  for (const page of await pages.keys()) {
    const html = await (await pages.match(page))?.text();
    for (const file of filesOf(html || "")) needed.add(file);
  }
  for (const { url } of all) {
    const file = url.slice(window.location.origin.length);
    if (!needed.has(file)) await files.delete(file);
  }
}

async function keep(
  userId: string,
  name: string,
  address: string,
  answer: Response,
  most: number,
) {
  const store = await caches.open(name);
  await store.put(address, answer);
  // What was kept first comes first.
  const all = await store.keys();
  await Promise.all(
    all
      .slice(0, Math.max(0, all.length - most))
      .map((old) => store.delete(old)),
  );
  // Somebody may have signed out in the meantime.
  if (!keepsCopies(userId)) await tidyCopies();
}

/**
 * Deletes what this device may not keep: everything after signing out and on a
 * shared computer, otherwise what belongs to another account.
 */
export async function tidyCopies() {
  if (!("caches" in window)) return;
  const userId = signedInUser();
  const kept = keepsCopies(userId) ? [pagesStore, answersOf(userId)] : [];
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name === pagesStore || name.startsWith(answersStore))
      .filter((name) => !kept.includes(name))
      .map((name) => caches.delete(name)),
  );
}
