import assert from "node:assert/strict";
import test from "node:test";
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

/** `forgets`: the browser keeps no cookies at all. */
function openPage({
  saved = null,
  page = "en",
  cookie = "",
  blocked = false,
  forgets = false,
} = {}) {
  const storage = new Map(saved ? [["bluedeck.language", saved]] : []);
  const writes = [];
  const cookies = [];
  const requests = [];
  const handlers = new Set();
  const refuse = () => {
    throw new Error("storage is blocked");
  };
  globalThis.document = {
    documentElement: { lang: page },
    get cookie() {
      return cookie;
    },
    set cookie(written) {
      cookies.push(written);
      if (!forgets) cookie = `other=1; ${written.split(";")[0]}`;
    },
  };
  globalThis.window = {
    location: { protocol: "https:", pathname: "/settings" },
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
  globalThis.fetch = async (address, { body }) => {
    requests.push([address, JSON.parse(body)]);
    throw new TypeError("no connection");
  };
  const store = loadModule("app/lib/languageStore.ts");
  return { ...store, storage, writes, cookies, requests, handlers };
}

const { fetch } = globalThis;
test.afterEach(() => {
  delete globalThis.window;
  delete globalThis.document;
  globalThis.fetch = fetch;
});

test("opening a page never overwrites the saved language", () => {
  const page = openPage({ saved: "tr" });
  const stop = page.subscribeLanguage(() => {});
  assert.equal(page.readLanguage(), "tr");
  stop();
  assert.deepEqual(page.writes, []);
  assert.deepEqual(page.cookies, []);
  assert.equal(page.storage.get("bluedeck.language"), "tr");
});

test("the language of the page applies only until somebody chooses", () => {
  const page = openPage({ page: "tr" });
  assert.equal(page.readLanguage(), "tr");
  assert.equal(page.readChosenLanguage(), null);
  page.saveLanguage("en");
  assert.equal(page.readLanguage(), "en");
  assert.equal(page.readChosenLanguage(), "en");
  assert.equal(openPage({ page: "" }).readLanguage(), "en");
});

test("a choice also reaches the server, which prepares the next page", () => {
  const page = openPage();
  page.saveLanguage("tr");
  assert.deepEqual(page.cookies, [
    "language=tr; path=/; max-age=31536000; samesite=lax; secure",
  ]);
  // What the page writes down itself lasts a week in Safari.
  assert.deepEqual(page.requests, [["/api/language", { language: "tr" }]]);
});

test("a visit repeats the choice only when the browser has forgotten it", () => {
  const known = openPage({ saved: "tr", cookie: "a=b; language=tr; c=d" });
  assert.equal(known.remindOfLanguage(), false);
  assert.deepEqual([known.cookies, known.requests], [[], []]);

  for (const cookie of ["", "language=en", "my-language=tr"]) {
    const page = openPage({ saved: "tr", cookie });
    assert.equal(page.remindOfLanguage(), true);
    assert.equal(page.cookies.length, 1);
    assert.equal(page.requests.length, 1);
    assert.equal(page.remindOfLanguage(), false);
  }

  // Somebody who never chose gets no cookie.
  const visitor = openPage({ page: "tr" });
  assert.equal(visitor.remindOfLanguage(), false);
  assert.deepEqual([visitor.cookies, visitor.requests], [[], []]);

  // Where there are no cookies the page would ask for itself for ever.
  const without = openPage({ saved: "tr", forgets: true });
  assert.equal(without.remindOfLanguage(), false);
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

test("a page in another language stays where it was", () => {
  openPage();
  const { leavePlace, returnToPlace } = loadModule("app/lib/keptPlace.ts");
  const scrolls = [];
  const focused = [];
  const button = (lang) => ({
    getAttribute: () => lang,
    focus: (how) => focused.push([lang, how]),
  });
  const place = (address, scroll, pressed) => {
    window.location.pathname = address;
    window.scrollY = scroll;
    document.activeElement = pressed;
  };
  window.scrollTo = ({ top }) => scrolls.push(top);
  document.querySelector = (selector) =>
    button(selector.match(/^button\[lang="(\w\w)"\]$/)[1]);

  // The first page of a visit.
  place("/settings", 0, button(null));
  returnToPlace();
  assert.deepEqual(scrolls, []);

  place("/settings", 340, button("tr"));
  leavePlace();
  place("/settings", 0, button(null));
  returnToPlace();
  assert.deepEqual(scrolls.splice(0), [340]);
  assert.deepEqual(focused.splice(0), [["tr", { preventScroll: true }]]);
  returnToPlace();
  assert.deepEqual(scrolls, []);

  // Without a connection the page did not start anew; the next one does.
  place("/settings", 340, button("en"));
  leavePlace();
  place("/yachts", 0, button(null));
  returnToPlace();
  place("/settings", 0, button(null));
  returnToPlace();
  assert.deepEqual([scrolls, focused], [[], []]);
});

// The page around everything -------------------------------------------------

/** A page that came in `page`, for somebody who may have chosen another. */
function provider(t, { page = "en", online = true, fields = [], ...device }) {
  const opened = openPage({ page, ...device });
  const { react, show } = stage();
  let address = "/settings";
  const asked = [];
  const listeners = new Set();
  Object.assign(globalThis.document, {
    querySelectorAll: () =>
      fields.map(({ type = "text", ...field }) =>
        Object.assign(new globalThis.HTMLInputElement(type), field),
      ),
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
  });
  Object.assign(globalThis.window, {
    scrollY: 0,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  });
  globalThis.MutationObserver = class {
    observe() {}
    disconnect() {}
  };
  globalThis.HTMLInputElement = class {
    constructor(type) {
      this.type = type;
    }
  };
  const navigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const connection = { onLine: online };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: connection,
  });
  t.after(() => {
    delete globalThis.MutationObserver;
    delete globalThis.HTMLInputElement;
    Object.defineProperty(globalThis, "navigator", navigator);
  });
  const { LanguageProvider } = loadModule(
    "app/components/LanguageProvider.tsx",
    {
      react,
      "next/navigation": {
        usePathname: () => address,
        useRouter: () => router,
      },
      "app/lib/languageStore.ts": opened,
    },
  );
  const router = { refresh: () => asked.push(address) };
  const drawn = show(() =>
    LanguageProvider({ pageLanguage: page, children: null }),
  );
  return {
    ...opened,
    connection,
    /** Where the page has asked the server for itself once more. */
    asked,
    get language() {
      return drawn.now.props.value.language;
    },
    choose: (language) => drawn.now.props.value.setLanguage(language),
    write(type = "text") {
      const target = new globalThis.HTMLInputElement(type);
      for (const listener of listeners) listener({ target });
    },
    go(to) {
      address = to;
      drawn.again();
    },
  };
}

test("the texts of the server follow the choice", (t) => {
  const page = provider(t, {});
  assert.equal(page.language, "en");
  page.choose("en");
  assert.deepEqual(page.asked, []);
  page.choose("tr");
  assert.equal(page.language, "tr");
  assert.deepEqual(page.asked, ["/settings"]);
});

test("nobody loses what they are writing to a new title", (t) => {
  const page = provider(t, {});
  page.write("radio");
  page.write();
  page.choose("tr");
  assert.equal(page.language, "tr");
  assert.deepEqual(page.asked, []);
  // The next page may have been fetched ahead in the old language.
  page.go("/yachts");
  assert.deepEqual(page.asked, ["/yachts"]);

  // Typed before the program was there, or filled in by the browser.
  const login = provider(t, {
    saved: "tr",
    fields: [
      { value: "", defaultValue: "" },
      { value: "a", defaultValue: "" },
    ],
  });
  assert.equal(login.language, "tr");
  assert.deepEqual(login.asked, []);

  // A box to tick always has a value; it is not something written.
  const stay = { type: "checkbox", value: "on", defaultValue: "" };
  const untouched = provider(t, { saved: "tr", fields: [stay] });
  assert.deepEqual(untouched.asked, ["/settings"]);
});

test("a page that could not know the choice asks once", (t) => {
  const forgotten = provider(t, { saved: "tr" });
  assert.equal(forgotten.language, "tr");
  assert.deepEqual(forgotten.asked, ["/settings"]);

  // A page this device has kept: it would come back as it is, for ever.
  const kept = provider(t, { saved: "tr", cookie: "language=tr" });
  assert.equal(kept.language, "tr");
  assert.deepEqual(kept.asked, []);
  const without = provider(t, { saved: "tr", forgets: true });
  assert.deepEqual(without.asked, []);

  const offline = provider(t, { online: false });
  offline.choose("tr");
  assert.deepEqual([offline.language, offline.asked], ["tr", []]);
  offline.connection.onLine = true;
  offline.go("/yachts");
  assert.deepEqual(offline.asked, ["/yachts"]);
});

test("a choice in another tab counts here as well", (t) => {
  const page = provider(t, {});
  page.storage.set("bluedeck.language", "tr");
  for (const handler of page.handlers) handler({ key: "bluedeck.language" });
  assert.equal(page.language, "tr");
  assert.deepEqual(page.asked, ["/settings"]);
});

test("the server remembers a language for a year, and nothing else", async () => {
  const { POST } = loadModule("app/api/language/route.ts");
  const send = (language, origin = "https://www.bluedeck.app") =>
    POST(
      new Request("https://www.bluedeck.app/api/language", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ language }),
      }),
    );
  const answer = await send("tr");
  assert.equal(answer.status, 204);
  const cookie = answer.headers.get("set-cookie");
  for (const part of [
    /^language=tr;/,
    /Path=\//i,
    /Max-Age=31536000/i,
    /SameSite=lax/i,
    /Secure/i,
  ]) {
    assert.match(cookie, part);
  }
  // The page has to see for itself whether it is still there.
  assert.doesNotMatch(cookie, /HttpOnly/i);
  for (const language of ["de", "tr; Domain=x", null, { a: 1 }]) {
    const refused = await send(language);
    assert.equal(refused.status, 400);
    assert.equal(refused.headers.get("set-cookie"), null);
  }
  assert.equal((await send("tr", "https://example.com")).status, 403);
});
