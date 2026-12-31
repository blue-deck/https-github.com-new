import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import test from "node:test";
import { pageAddresses } from "./helpers/pages.mjs";

// BlueDeck is the operations system for yachts and nothing else. Jobs and the
// search for crew were part of it until the end of 2026, see
// docs/arsiv/is-platformu.md. These tests make sure that no trace of them comes
// back by accident.

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

/** What somebody could read on the site, or what leads there. */
const sources = [
  ...globSync("app/**/*.{ts,tsx,css}", { cwd: root }),
  "public/sw.js",
  "next.config.ts",
];

const traces = [
  // English
  /\b(?:find|post|publish|see|apply for|search)(?: a| an| the| all| new)? jobs?\b/i,
  /\bjob (?:posts?|alerts?|board|search|offers?|seekers?)\b/i,
  /\bfind[- ]crew\b/i,
  /\b(?:recruit\w*|vacanc\w+|applicants?|hiring|employers?|careers?)\b/i,
  /\bmarketplace\b/i,
  /\bcouple or team\b/i,
  // Turkish
  /(?<!\p{L})(?:[iİ]ş (?:ilan|bul|ara)|[iİ]lan(?:ı|lar|ınız|a|da)?(?!\p{L})|başvur(?:u|an)|[iİ]şveren|kariyer|adaylar|maaş)/iu,
  /mürettebat bul(?!un)/iu,
  /[iİ]şe al(?!ış)/iu,
];
const isTrace = (line) => traces.some((trace) => trace.test(line));

test("no page speaks of jobs or offers to find crew", () => {
  assert.ok(sources.length > 300, `${sources.length} files`);
  for (const sentence of [
    "Find jobs on yachts",
    "This job post is no longer online.",
    "Open Find Crew",
    "Your career at sea",
    "Hiring access could not be verified.",
    "İlan bulunamadı.",
    "Yeni ilanlar",
    "Başvurunuz gönderilemedi.",
    "İşveren karar verdiğinde",
    "İş bul",
    "Mürettebat Bul’da görünür",
    "İşe alındınız",
  ]) {
    assert.ok(isTrace(sentence), sentence);
  }
  for (const sentence of [
    "The nightly job runs it.",
    "Mürettebat bulunamadı.",
    "Bilanço",
    "Kontrol listesi bulundu, işler bitti.",
    "Yata alışmak zaman alır.",
  ]) {
    assert.ok(!isTrace(sentence), sentence);
  }
  const found = sources.flatMap((path) =>
    read(path)
      .split("\n")
      .flatMap((line, index) =>
        isTrace(line)
          ? [`${path}:${index + 1}: ${line.trim().slice(0, 120)}`]
          : [],
      ),
  );
  assert.deepEqual(found, []);
});

test("the old addresses are gone, and nothing leads to them", () => {
  const old = ["/jobs", "/find-crew", "/hiring", "/portal", "/pricing"];
  for (const page of pageAddresses) {
    assert.ok(!old.some((address) => page.startsWith(address)), page);
  }
  for (const folder of ["employer", "find-crew", "jobs", "job-alerts"]) {
    assert.ok(!existsSync(new URL(`app/api/${folder}`, root)), folder);
  }
  const links = sources.filter((path) =>
    /["'`]\/(?:jobs|find-crew|hiring|portal|pricing)(?:[/?"'`]|$)/m.test(
      read(path),
    ),
  );
  assert.deepEqual(links, []);
});

test("the way back is written down", () => {
  const archive = read("docs/arsiv/is-platformu.md");
  assert.match(archive, /arsiv\/is-platformu-2026-12-31/);
});
