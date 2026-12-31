"use client";

import { isMemberPage } from "./memberPages";
import { isOwnDevice } from "./ownDevice";
import { readPersistedSupabaseBrowserSession } from "./supabase";

/**
 * What stays on this device so that BlueDeck also opens without a connection:
 * the pages that were open last and what they showed. Only on the member's own
 * device, and only until they sign out. public/sw.js answers with a kept page
 * when the network does not.
 */
const pagesStore = "bluedeck-pages";
const answersStore = "bluedeck-answers";
/**
 * Raise this when an answer gets another shape: a newer page would not
 * understand what an older one has kept. Should that be forgotten, the page
 * for faults puts it right; see forgetOldAnswers in memberApi.ts.
 */
const shapeOfAnswers = 3;
/** The program itself, without anything personal; the worker adds to it. */
const filesStore = "bluedeck-files";

const mostPages = 60;
const mostAnswers = 100;
const mostFiles = 600;
const largestAnswer = 500_000;
const longestKept = 30 * 24 * 60 * 60 * 1_000;

const keptAtHeader = "X-Kept-At";
const buildHeader = "X-Build";

/** The stored session itself is asked: it is gone the moment they sign out. */
function keepsCopies(userId: string) {
  return (
    "caches" in window &&
    Boolean(userId) &&
    userId === readPersistedSupabaseBrowserSession().userId &&
    isOwnDevice()
  );
}

/** Every account has a store of its own, so nobody sees another one's. */
function answersOf(userId: string) {
  return `${answersStore}-${shapeOfAnswers}-${userId}`;
}

/** Some questions name the day, and yesterday's answer is better than none. */
function withoutDay(address: string) {
  const { pathname, searchParams } = new URL(address, window.location.origin);
  searchParams.delete("today");
  const question = searchParams.toString();
  return question ? `${pathname}?${question}` : pathname;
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
    withoutDay(address),
    new Response(text, { headers: { [keptAtHeader]: String(Date.now()) } }),
    mostAnswers,
  );
}

/** What this address answered last, and when. */
export async function keptAnswer(userId: string, address: string) {
  if (!keepsCopies(userId)) return null;
  const kept = await caches.match(withoutDay(address), {
    cacheName: answersOf(userId),
  });
  if (!kept || isOutdated(kept)) return null;
  return { data: (await kept.json()) as unknown, at: keptAt(kept) };
}

function keptAt(kept: Response) {
  return Number(kept.headers.get(keptAtHeader));
}

function isOutdated(kept: Response) {
  return Date.now() - keptAt(kept) > longestKept;
}

/** Lets go of every answer; the next visits keep new ones. */
export async function forgetAnswers() {
  if (!("caches" in window)) return;
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(answersStore))
      .map((name) => caches.delete(name)),
  );
}

/** The server says that this does not exist any more. */
export async function forgetAnswer(userId: string, address: string) {
  if (!keepsCopies(userId)) return;
  const store = await caches.open(answersOf(userId));
  await store.delete(withoutDay(address));
}

/**
 * Keeps a page of the member. The page itself says nothing personal; that is
 * in the answers. It stays the same until BlueDeck is renewed.
 */
export async function keepPage(userId: string, pathname: string) {
  // The worker answers with the page later. During a first visit it may still
  // be on its way, and a page that was quicker does not belong to it.
  const worker = navigator.serviceWorker;
  if (
    !worker ||
    !isMemberPage(pathname) ||
    pathname.startsWith("/admin") ||
    !(await worker.ready) ||
    !keepsCopies(userId)
  ) {
    return;
  }
  const build = document.documentElement.dataset.build || "";
  const kept = await caches.match(pathname, { cacheName: pagesStore });
  if (kept?.headers.get(buildHeader) === build) {
    // Now it is the page that was open last, and the last one to go.
    await keep(userId, pagesStore, pathname, kept, mostPages);
    return;
  }

  const answer = await fetch(pathname, { headers: { Accept: "text/html" } });
  const html = await answer.text();
  // This window belongs to the BlueDeck it began with. A renewed one has files
  // that nobody has loaded here yet.
  if (!answer.ok || answer.redirected || buildOf(html) !== build) return;
  const store = await caches.open(filesStore);
  const files = [...new Set([...filesOf(html), ...filesOfThisWindow()])];
  await Promise.all(files.map((file) => keepFile(store, file)));
  const headers = new Headers(answer.headers);
  headers.delete("Content-Encoding");
  headers.delete("Content-Length");
  headers.set(buildHeader, build);
  await keep(
    userId,
    pagesStore,
    pathname,
    new Response(html + noteOf(files), { headers }),
    mostPages,
  );
  await tidyFiles(store);
}

function buildOf(html: string) {
  return html.match(/<html[^>]* data-build="([^"]*)"/)?.[1] || "";
}

/** The program, and what every page shows of BlueDeck itself: its logo. */
function filesOf(html: string) {
  return html.match(/\/(?:_next\/static|media)\/[^"'\\\s<>)]+/g) || [];
}

/**
 * Also what was loaded after the page, such as the menu of the account, and
 * the pictures of BlueDeck in the size of this screen.
 */
function filesOfThisWindow() {
  return performance
    .getEntriesByType("resource")
    .map(({ name }) => new URL(name))
    .filter(({ origin }) => origin === window.location.origin)
    .map(({ pathname, search }) => pathname + search)
    .filter((file) => file.startsWith("/_next/static/") || isPicture(file));
}

function isPicture(file: string) {
  return file.startsWith("/_next/image?url=%2F") || file.startsWith("/media/");
}

// A page does not name what it loads later, so a kept one gets a note of all
// its files.
const noteBegins = "<!--files ";
const noteEnds = "-->";

function noteOf(files: string[]) {
  return `${noteBegins}${files.join(" ")}${noteEnds}`;
}

function filesInNote(html: string) {
  const begins = html.lastIndexOf(noteBegins);
  if (begins < 0) return [];
  return html.slice(begins + noteBegins.length, -noteEnds.length).split(" ");
}

async function keepFile(files: Cache, file: string) {
  if (await files.match(file)) return;
  const answer = await fetch(file, { headers: { Accept: "image/webp,*/*" } });
  if (answer.ok) await files.put(file, answer);
  // A page also opens without a picture, but not without the program.
  else if (!isPicture(file)) throw new Error(`${file} could not be kept.`);
}

/** Once in a while, only what the kept pages need stays. */
async function tidyFiles(files: Cache) {
  const all = await files.keys();
  if (all.length <= mostFiles) return;
  const pages = await caches.open(pagesStore);
  const needed = new Set(filesOfThisWindow());
  for (const page of await pages.keys()) {
    const html = await (await pages.match(page))?.text();
    for (const file of filesInNote(html || "")) needed.add(file);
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
 * shared computer, otherwise what belongs to another account or is too old.
 */
export async function tidyCopies() {
  if (!("caches" in window)) return;
  const { userId } = readPersistedSupabaseBrowserSession();
  const kept = keepsCopies(userId) ? [pagesStore, answersOf(userId)] : [];
  const names = await caches.keys();
  if (kept.length && names.includes(answersOf(userId))) {
    const answers = await caches.open(answersOf(userId));
    for (const address of await answers.keys()) {
      const answer = await answers.match(address);
      if (answer && isOutdated(answer)) await answers.delete(address);
    }
  }
  await Promise.all(
    names
      .filter((name) => name === pagesStore || name.startsWith(answersStore))
      .filter((name) => !kept.includes(name))
      .map((name) => caches.delete(name)),
  );
}
