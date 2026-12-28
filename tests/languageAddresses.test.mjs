import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";
import { pageAddresses, pageExists } from "./helpers/pages.mjs";

// The rules are judged by the framework's own reading of them.
const require = createRequire(import.meta.url);
const {
  getPathMatch,
} = require("next/dist/shared/lib/router/utils/path-match");
const {
  matchHas,
  prepareDestination,
} = require("next/dist/shared/lib/router/utils/prepare-destination");
const { sitePath } = loadModule("app/lib/languageAddresses.ts");
const config = loadModule("next.config.ts").default;

/** What is delivered when a browser asks for an address. */
async function delivered(address, { cookie = "", spoken } = {}) {
  const url = new URL(address, "https://www.bluedeck.app");
  const request = {
    url: url.href,
    headers: {
      host: url.host,
      cookie,
      ...(spoken ? { "accept-language": spoken } : {}),
    },
    cookies: Object.fromEntries(
      cookie
        .split("; ")
        .filter(Boolean)
        .map((part) => part.split("=")),
    ),
  };
  const apply = (path, rule) => {
    const params = getPathMatch(rule.source, { removeUnnamedParams: true })(
      path,
    );
    if (!params) return null;
    const found = matchHas(request, {}, rule.has, rule.missing);
    if (!found) return null;
    return prepareDestination({
      appendParamsToQuery: false,
      destination: rule.destination,
      params: { ...params, ...found },
      query: {},
    }).parsedDestination.pathname;
  };

  for (const rule of await config.redirects()) {
    const target = apply(url.pathname, rule);
    if (target !== null) return { redirect: target };
  }
  const { beforeFiles, afterFiles } = await config.rewrites();
  let path = url.pathname;
  for (const rule of beforeFiles) path = apply(path, rule) ?? path;
  return { page: path, unlessFile: apply(path, afterFiles[0]) };
}

test("the QR code on a printed CV still leads to the photos", async () => {
  // They stand below the CV now.
  assert.deepEqual(await delivered("/crew/3A77719F/gallery"), {
    redirect: "/crew/3A77719F",
  });
  assert.deepEqual(await delivered("/crew/3A77719F"), {
    page: "/en/crew/3A77719F",
    unlessFile: null,
  });
});

const turkish = { spoken: "tr-TR,tr;q=0.9,en-US;q=0.8" };
const german = { spoken: "de-DE,de;q=0.9,tr;q=0.8,en;q=0.7" };

test("a page comes in the language of the browser, unless one was chosen", async () => {
  for (const [visitor, language] of [
    [{}, "en"],
    [turkish, "tr"],
    [{ spoken: "tr" }, "tr"],
    [{ spoken: "TR-tr;q=1" }, "tr"],
    [german, "en"],
    [{ spoken: "trv-TW" }, "en"],
    [{ ...turkish, cookie: "a=1; language=en" }, "en"],
    [{ ...german, cookie: "language=tr; b=2" }, "tr"],
    [{ ...turkish, cookie: "language=xx" }, "tr"],
    [{ ...german, cookie: "language=" }, "en"],
    [{ ...german, cookie: "language=trust" }, "en"],
  ]) {
    for (const [address, inside] of [
      ["/", ""],
      ["/jobs?q=deck", "/jobs"],
      ["/yachts/1/crew", "/yachts/1/crew"],
      ["/english", "/english"],
      ["/trust", "/trust"],
      ["/apis", "/apis"],
    ]) {
      assert.deepEqual(
        await delivered(address, visitor),
        { page: `/${language}${inside}`, unlessFile: null },
        `${address} ${JSON.stringify(visitor)}`,
      );
    }
  }
});

test("programs and files stay where they are", async () => {
  for (const address of [
    "/api/jobs",
    "/api",
    "/_next/static/chunks/a.js",
    "/_next/image",
  ]) {
    assert.deepEqual(await delivered(address, turkish), {
      page: address,
      unlessFile: null,
    });
  }
  for (const address of [
    "/robots.txt",
    "/sw.js",
    "/media/hero/photo.webp",
    "/.well-known/assetlinks.json",
  ]) {
    assert.deepEqual(await delivered(address, turkish), {
      page: address,
      // The page that says there is nothing here, should the file be missing.
      unlessFile: `/en${address}`,
    });
  }
});

test("the inner addresses lead to the ones everybody knows", async () => {
  for (const [address, redirect] of [
    ["/tr", "/"],
    ["/en", "/"],
    ["/tr/jobs", "/jobs"],
    ["/EN/yachts/1/crew", "/yachts/1/crew"],
  ]) {
    assert.deepEqual(await delivered(address, turkish), { redirect });
  }
  assert.deepEqual(await delivered("/contact"), { redirect: "/support" });
});

test("addresses that were given out earlier still lead somewhere", async () => {
  for (const [address, redirect] of [
    ["/guides", "/blog"],
    ["/guides/crew-cv-hazirlama", "/blog/yacht-crew-cv"],
    ["/guides/first-week-onboard", "/blog/first-week-onboard"],
    ["/services", "/yacht-os"],
    ["/management", "/yacht-os"],
  ]) {
    assert.deepEqual(await delivered(address), { redirect });
    assert.ok(pageExists(redirect), redirect);
  }
});

test("a program sees the same address as the visitor", () => {
  for (const [inside, address] of [
    ["/tr", "/"],
    ["/en/jobs", "/jobs"],
    ["/jobs", "/jobs"],
    ["/trust", "/trust"],
    ["/", "/"],
    [null, "/"],
  ]) {
    assert.equal(sitePath(inside), address);
  }
});

test("no page takes the place of a language", () => {
  assert.ok(pageAddresses.includes("/jobs"));
  for (const address of pageAddresses) {
    assert.doesNotMatch(address, /^\/(en|tr|api|_next)(\/|$)/);
  }
});
