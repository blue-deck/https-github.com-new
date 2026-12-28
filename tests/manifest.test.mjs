import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const root = new URL("../", import.meta.url);

/** What a device with these languages is told about BlueDeck. */
function manifest(languages) {
  const { default: describe } = loadModule("app/manifest.ts", {
    "next/headers": {
      headers: async () => new Headers({ "Accept-Language": languages }),
    },
  });
  return describe();
}

test("the installed BlueDeck opens the dashboard and keeps its identity", async () => {
  const described = await manifest("en-GB,en;q=0.9");
  assert.equal(described.name, "BlueDeck");
  assert.equal(described.start_url, "/dashboard");
  assert.equal(described.id, "/");
  assert.equal(described.display, "standalone");
});

test("it speaks the language of the device", async () => {
  const turkish = await manifest("tr-TR,tr;q=0.9,en;q=0.8");
  assert.equal(turkish.lang, "tr");
  assert.deepEqual(
    turkish.shortcuts.map(({ name, url }) => [name, url]),
    [
      ["İş ilanları", "/jobs"],
      ["Mesajlar", "/messages"],
      ["Bildirimler", "/notifications"],
    ],
  );
  for (const languages of ["de-DE,de;q=0.9,tr;q=0.5", "", "trv"]) {
    assert.equal((await manifest(languages)).lang, "en", languages);
  }
});

test("every icon is there, with the revision the worker uses", async () => {
  const { icons, shortcuts } = await manifest("en");
  const worker = await readFile(new URL("public/sw.js", root), "utf8");
  const revision = worker.match(/PWA_ASSET_REVISION = "([^"]+)"/)[1];
  for (const { src } of [...icons, ...shortcuts.flatMap((one) => one.icons)]) {
    const { pathname, searchParams } = new URL(src, "https://www.bluedeck.app");
    assert.ok(existsSync(new URL(`public${pathname}`, root)), src);
    assert.equal(searchParams.get("v"), revision);
  }
  assert.ok(icons.some(({ purpose }) => purpose === "maskable"));
});
