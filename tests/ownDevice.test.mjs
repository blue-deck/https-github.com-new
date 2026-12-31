import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const { chooseOwnDevice, forgetOwnDevice, isOwnDevice } = loadModule(
  "app/lib/ownDevice.ts",
);

const phone = "(hover: none) and (pointer: coarse)";
const installed = "(display-mode: standalone)";

/** A device that answers these questions of the page with yes. */
function device(t, { matches = [], storage = true, app = false } = {}) {
  const stored = new Map();
  const refuse = () => {
    throw new Error("storage is blocked");
  };
  globalThis.window = {
    matchMedia: (query) => ({ matches: matches.includes(query) }),
    localStorage: storage
      ? {
          getItem: (key) => stored.get(key) ?? null,
          setItem: (key, value) => stored.set(key, value),
          removeItem: (key) => stored.delete(key),
        }
      : { getItem: refuse, setItem: refuse, removeItem: refuse },
    ...(app && { webkit: { messageHandlers: { bluedeck: {} } } }),
  };
  t.after(() => delete globalThis.window);
}

test("a phone and an installed BlueDeck are somebody's own", (t) => {
  device(t, { matches: [phone] });
  assert.equal(isOwnDevice(), true);
  device(t, { matches: [installed] });
  assert.equal(isOwnDevice(), true);
  // The app for iPhone and iPad, also with a keyboard and a mouse.
  device(t, { app: true });
  assert.equal(isOwnDevice(), true);
});

test("a computer is shared until the member says otherwise", (t) => {
  device(t);
  assert.equal(isOwnDevice(), false);
  chooseOwnDevice(true);
  assert.equal(isOwnDevice(), true);
  // The next person who signs in here is asked again.
  forgetOwnDevice();
  assert.equal(isOwnDevice(), false);
});

test("a phone can be a shared one as well", (t) => {
  device(t, { matches: [phone] });
  chooseOwnDevice(false);
  assert.equal(isOwnDevice(), false);
  forgetOwnDevice();
  assert.equal(isOwnDevice(), true);
});

test("without storage the kind of the device decides", (t) => {
  device(t, { matches: [phone], storage: false });
  chooseOwnDevice(false);
  forgetOwnDevice();
  assert.equal(isOwnDevice(), true);
  device(t, { storage: false });
  chooseOwnDevice(true);
  assert.equal(isOwnDevice(), false);
});
