import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const app = new URL("../app/", import.meta.url);
const pages = readdirSync(new URL("[lang]/", app), { recursive: true })
  .filter((path) => /(^|\/)page\.tsx$/.test(path))
  .map((path) => `[lang]/${path}`);
const read = (path) => readFileSync(new URL(path, app), "utf8");

/** A page and everything it consists of. */
function parts(path, found = new Set()) {
  if (found.has(path)) return found;
  found.add(path);
  for (const [, name] of read(path).matchAll(/from "(\.[^"]+)"/g)) {
    const part = [".ts", ".tsx"]
      .map((end) => new URL(`${name}${end}`, new URL(path, app)))
      .find((file) => existsSync(file));
    if (part) parts(part.pathname.slice(app.pathname.length), found);
  }
  return found;
}

test("a page that is prepared once knows nothing about a single visit", () => {
  const prepared = pages.filter((path) => read(path).includes("onFirstVisit"));
  assert.ok(prepared.length >= 10, String(prepared.length));
  for (const path of prepared) {
    const source = read(path);
    assert.doesNotMatch(
      source,
      /searchParams|next\/headers|connection\(|force-dynamic/,
      path,
    );
  }
});

test("a page that reads its address has a stand-in while it is prepared", () => {
  const asking = pages.filter((path) =>
    [...parts(path)].some((part) => read(part).includes("useSearchParams(")),
  );
  assert.ok(asking.length >= 4, String(asking));
  // Without it the build stops, or the hosting answers with a fault; the
  // development version says nothing.
  for (const path of asking) {
    assert.match(read(path), /<Suspense fallback=/, path);
  }
});

test("every page has a title of its own in both languages", async () => {
  const { memberPage, publicPage } = loadModule("app/lib/pageMetadata.ts");
  const title = { en: "My yachts", tr: "Yatlarım" };
  const at = (lang) => ({ params: Promise.resolve({ lang }) });
  assert.deepEqual(await memberPage(title)(at("tr")), {
    title: "Yatlarım | BlueDeck",
    referrer: "no-referrer",
    robots: { index: false, follow: false },
  });
  assert.equal(
    (await memberPage(title)(at("api"))).title,
    "My yachts | BlueDeck",
  );
  const words = {
    en: { title: "Support | BlueDeck", description: "Answers." },
    tr: { title: "Destek | BlueDeck", description: "Yanıtlar." },
  };
  const support = await publicPage("/support", words)(at("tr"));
  assert.equal(support.title, "Destek | BlueDeck");
  assert.deepEqual(support.alternates, { canonical: "/support" });
  assert.equal(support.openGraph.locale, "tr_TR");
  assert.equal(support.robots, undefined);

  const withoutWords = pages.filter((path) => {
    const folder = path.slice(0, -"page.tsx".length);
    const own = [path, `${folder}layout.tsx`]
      .filter((file) => existsSync(new URL(file, app)))
      .map(read)
      .join("\n");
    return !/generateMetadata/.test(own) && !/edirect\(/.test(own);
  });
  assert.deepEqual(withoutWords, ["[lang]/[...address]/page.tsx"]);
});
