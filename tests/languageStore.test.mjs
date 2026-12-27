import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

function openPage({ saved = null, browser = "en-GB", blocked = false } = {}) {
  const storage = new Map(saved ? [["bluedeck.language", saved]] : []);
  const writes = [];
  const handlers = new Set();
  const refuse = () => {
    throw new Error("storage is blocked");
  };
  globalThis.window = {
    navigator: { language: browser },
    localStorage: {
      getItem: (key) => (blocked ? refuse() : (storage.get(key) ?? null)),
      setItem: (key, value) => {
        if (blocked) refuse();
        writes.push([key, value]);
        storage.set(key, value);
      },
    },
    addEventListener: (_type, handler) => handlers.add(handler),
    removeEventListener: (_type, handler) => handlers.delete(handler),
  };
  const store = loadModule("app/lib/languageStore.ts");
  return { ...store, storage, writes, handlers };
}

test.afterEach(() => {
  delete globalThis.window;
});

test("opening a page never overwrites the saved language", () => {
  const page = openPage({ saved: "tr" });
  const stop = page.subscribeLanguage(() => {});
  assert.equal(page.readLanguage(), "tr");
  stop();
  assert.deepEqual(page.writes, []);
  assert.equal(page.storage.get("bluedeck.language"), "tr");
});

test("the browser's language applies only until the member chooses", () => {
  const page = openPage({ browser: "tr-TR" });
  assert.equal(page.readLanguage(), "tr");
  page.saveLanguage("en");
  assert.equal(page.readLanguage(), "en");
  assert.equal(openPage({ browser: "de-DE" }).readLanguage(), "en");
});

test("a choice reaches every listener, also from another tab", () => {
  const page = openPage({ saved: "en" });
  let changes = 0;
  const stop = page.subscribeLanguage(() => (changes += 1));
  page.saveLanguage("tr");
  assert.equal(changes, 1);
  for (const handler of page.handlers) handler({ key: "something-else" });
  assert.equal(changes, 1);
  for (const handler of page.handlers) handler({ key: "bluedeck.language" });
  assert.equal(changes, 2);
  stop();
  assert.equal(page.handlers.size, 0);
});

test("the choice still works while the browser blocks storage", () => {
  const page = openPage({ blocked: true });
  assert.equal(page.readLanguage(), "en");
  page.saveLanguage("tr");
  assert.equal(page.readLanguage(), "tr");
});
