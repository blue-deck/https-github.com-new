import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { partsOf, stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";
import { pageExists } from "./helpers/pages.mjs";

const { areas, isCurrent, memberAreas, memberTabs, placeOf } = loadModule(
  "app/components/site/areas.ts",
);
const unread = "/api/notifications/unread";
const userId = "90000000-0000-4000-8000-000000000001";

/** Draws a part of the frame for a member, a visitor ("") or nobody yet. */
function frame(name, { user = null, props = {}, ...more } = {}) {
  const html = drawing({
    ...more,
    mocks: {
      "app/lib/signedInUser.ts": { useSignedInUser: () => user },
      ...more.mocks,
    },
  }).draw(`app/components/site/${name}.tsx`, more.part || name, props);
  return {
    html,
    text: readable(html),
    links: links(html),
    places: links(html).map(([, href]) => href),
    actions: buttons(html),
  };
}

test("every area has a page and a name in both languages", () => {
  for (const [name, { href, en, tr }] of Object.entries(areas)) {
    assert.ok(pageExists(href), `${name} leads to ${href}`);
    assert.ok(en && tr, name);
  }
  assert.equal(areas.tasks.tr, "Görevlerim");
});

test("a member finds what the account can do, and nothing else", () => {
  const of = (role, isAdmin = false) =>
    memberAreas(signedIn(role).capabilities, isAdmin);
  for (const role of ["crew", "captain"]) {
    assert.deepEqual(
      of(role),
      ["dashboard", "yachts", "tasks", "profile", "cv", "messages"],
      role,
    );
  }
  for (const role of ["owner", "management"]) {
    assert.deepEqual(
      of(role, true),
      ["dashboard", "yachts", "messages", "administration"],
      role,
    );
  }
  // What is not known yet is not guessed.
  assert.deepEqual(memberAreas(null, false), ["dashboard", "messages"]);
});

test("the four places at the bottom of a phone fit the account", () => {
  const first = ["dashboard", "yachts", "messages"];
  for (const [role, last] of [
    ["crew", "profile"],
    ["captain", "profile"],
    ["owner", "settings"],
    ["management", "settings"],
  ]) {
    assert.deepEqual(
      memberTabs(signedIn(role).capabilities),
      [...first, last],
      role,
    );
  }
  assert.deepEqual(memberTabs(null), [...first, null]);
});

test("with a single yacht the way leads right to it", () => {
  const yachts = (...ids) =>
    signedIn("crew", { yachts: ids.map((id) => ({ id, name: id })) })
      .capabilities;
  const { href, tr } = placeOf("yachts", yachts("Y1"));
  assert.deepEqual([href, tr], ["/yachts/Y1", "Yatım"]);
  for (const known of [yachts(), yachts("Y1", "Y2"), null]) {
    assert.equal(placeOf("yachts", known), areas.yachts);
  }
  assert.equal(placeOf("messages", yachts("Y1")), areas.messages);
});

test("an area is current on its own pages only", () => {
  assert.ok(isCurrent("/yachts", "yachts"));
  assert.ok(isCurrent("/yachts/1", "yachts"));
  assert.ok(isCurrent("/yachts/1/work/2", "yachts"));
  assert.ok(isCurrent("/crew/tasks/1", "tasks"));
  assert.ok(!isCurrent("/yachtsmen", "yachts"));
  assert.ok(!isCurrent("/", "yachts"));
  // The CV has a place of its own, below the profile.
  assert.ok(isCurrent("/profile/cv", "cv"));
  assert.ok(!isCurrent("/profile/cv", "profile"));
  assert.ok(isCurrent("/profile", "profile"));
});

test("the header shows visitors the way in and members their areas", () => {
  const visitor = frame("SiteHeader", { user: "", language: "tr" });
  assert.deepEqual(visitor.places, [
    "#main-content",
    "/",
    "/features",
    "/blog",
    "/about",
    "/support",
    "/login",
    "/signup",
  ]);
  assert.match(visitor.text, /Giriş yap Hesap aç/);
  assert.deepEqual(visitor.actions, ["EN, English", "TR, Türkçe", "Menüyü aç"]);
  assert.doesNotMatch(visitor.html, /data-only/);

  const member = frame("SiteHeader", { user: userId, address: "/messages/1" });
  assert.deepEqual(member.places, [
    "#main-content",
    "/",
    "/dashboard",
    "/yachts",
    "/messages",
    "/blog",
    "/support",
  ]);
  assert.match(member.html, /aria-current="page" href="\/messages"/);
});

test("before anybody is known the page is ready for both", () => {
  const { html, places } = frame("SiteHeader");
  const only = (viewer) =>
    links(
      [...html.matchAll(/<a\b[^>]*data-only="(\w+)"[^>]*>[\s\S]*?<\/a>/g)]
        .filter(([, kind]) => kind === viewer)
        .map(([link]) => link)
        .join(""),
    ).map(([, href]) => href);
  assert.deepEqual(only("member"), ["/dashboard", "/yachts", "/messages"]);
  assert.deepEqual(only("visitor"), ["/features", "/about"]);
  assert.match(html, /<div class="[^"]*" data-only="visitor">/);
  assert.ok(places.includes("/login"));

  // The style sheet shows the right one, by the mark that is set before the
  // first picture of the page.
  const styles = readFileSync(
    new URL("../app/components/site/site.module.css", import.meta.url),
    "utf8",
  );
  assert.match(
    styles,
    /html:not\(\[data-member\]\)\) \.bar \[data-only="member"\],\s*:global\(html\[data-member\]\) \.bar \[data-only="visitor"\] \{\s*display: none;/,
  );
});

test("the app begins with the dashboard and does not praise itself", () => {
  const inApp = {
    "app/lib/useInstalledApp.ts": { useInstalledApp: () => true },
  };
  const places = (user, mocks) =>
    frame("SiteHeader", { user, mocks }).places.filter(
      (place) => !place.startsWith("#"),
    );
  assert.deepEqual(places("", inApp), [
    "/dashboard",
    "/support",
    "/login",
    "/signup",
  ]);
  assert.deepEqual(places(userId, inApp), [
    "/dashboard",
    "/dashboard",
    "/yachts",
    "/messages",
    "/support",
  ]);
  assert.equal(places("")[0], "/");
});

test("the header keeps the mark of a member up to date", () => {
  const marks = [];
  const { react, show } = stage();
  let user = null;
  const { SiteHeader } = loadModule("app/components/site/SiteHeader.tsx", {
    react,
    "next/dynamic": { __esModule: true, default: () => () => null },
    "next/link": { __esModule: true, default: () => null },
    "next/image": { __esModule: true, default: () => null },
    "next/navigation": { usePathname: () => "/" },
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
    "app/lib/signedInUser.ts": { useSignedInUser: () => user },
    "app/lib/useInstalledApp.ts": { useInstalledApp: () => false },
  });
  globalThis.document = {
    documentElement: {
      toggleAttribute: (name, on) => marks.push([name, on]),
    },
  };
  try {
    const page = show(() => SiteHeader());
    assert.deepEqual(marks, [], "only the browser knows");
    user = userId;
    page.again();
    user = "";
    page.again();
    assert.deepEqual(marks, [
      ["data-member", true],
      ["data-member", false],
    ]);
  } finally {
    delete globalThis.document;
  }
});

test("the account menu says whose it is, what is new and how to leave", () => {
  const menu = (language, account, answers = {}) =>
    frame("MemberTools", {
      part: "AccountMenu",
      language,
      account,
      answers,
      address: "/yachts/1",
      props: { onClose() {} },
    });
  const captain = menu("tr", signedIn("captain"), {
    [unread]: { conversations: 2, notifications: 5 },
  });
  assert.match(captain.text, /^Elif Kaya Kaptan|EK Elif Kaya Kaptan/);
  assert.match(captain.html, /aria-label="2 yeni">2</);
  assert.match(captain.html, /aria-current="page" href="\/yachts"/);
  assert.deepEqual(captain.places, [
    ...memberAreas(signedIn("captain").capabilities, false).map(
      (name) => areas[name].href,
    ),
    "/settings",
    "/support",
    "/blog",
  ]);
  assert.deepEqual(captain.actions, [
    "Kapat",
    "Çıkış yap",
    "EN, English",
    "TR, Türkçe",
  ]);

  // Everybody can leave, also while the account is not known.
  const unknown = menu("en", { status: "unavailable", person: null });
  assert.match(unknown.text, /BlueDeck account/);
  assert.ok(unknown.actions.includes("Log out"));
  assert.ok(unknown.places.includes("/settings"));
});

test("a menu closes when another page is shown", () => {
  let pathname = "/yachts";
  const { react, show } = stage();
  const { useMenu } = loadModule("app/components/site/useMenu.ts", {
    react,
    "app/lib/useSitePath.ts": { useSitePath: () => pathname },
  });
  const menu = show(() => useMenu());
  assert.equal(menu.now.isOpen, false);
  menu.now.open();
  assert.equal(menu.now.isOpen, true);
  menu.now.close();
  assert.equal(menu.now.isOpen, false);

  menu.now.open();
  pathname = "/blog";
  menu.again();
  assert.equal(menu.now.isOpen, false);
  pathname = "/yachts";
  menu.again();
  assert.equal(menu.now.isOpen, false, "going back does not open it again");
});

test("the bar at the bottom of a phone is for members", () => {
  const tabs = (more) =>
    frame("MemberTabs", { address: "/dashboard", ...more });
  const crew = tabs({
    user: userId,
    account: signedIn("crew", { yachts: [{ id: "Y1", name: "M/Y Aurora" }] }),
    language: "tr",
    answers: { [unread]: { conversations: 12, notifications: 0 } },
  });
  assert.deepEqual(crew.links, [
    ["Panel", "/dashboard"],
    ["Yatım", "/yachts/Y1"],
    ["9+ Mesajlar", "/messages"],
    ["Profilim", "/profile"],
  ]);
  assert.match(crew.html, /aria-label="Mesajlar, 12 yeni"/);
  assert.match(crew.html, /aria-current="page" href="\/dashboard"/);

  // Its place is there before anybody is known, and not for visitors.
  const early = tabs();
  assert.match(early.html, /data-site-tabs/);
  assert.deepEqual(early.places, []);
  assert.equal(tabs({ user: "" }).html, "");
  // Those that everybody has do not wait for the account.
  assert.deepEqual(
    tabs({ user: userId, account: { status: "checking" } }).places,
    ["/dashboard", "/yachts", "/messages"],
  );
  // There is the field for writing.
  const conversation = { user: userId, account: signedIn("crew") };
  assert.equal(tabs({ ...conversation, address: "/messages/1" }).html, "");
  assert.notEqual(tabs({ ...conversation, address: "/messages" }).html, "");
});

test("the footer leads to everything that must be found", () => {
  const { places, text } = frame("SiteFooter", { language: "tr" });
  for (const href of places) {
    assert.ok(pageExists(href) || href.startsWith("mailto:"), href);
  }
  for (const href of [
    "/privacy",
    "/terms",
    "/account-deletion",
    "/support",
    "/trust",
  ]) {
    assert.ok(places.includes(href), href);
  }
  assert.match(text, /© \d{4} BlueDeck\. Tüm hakları saklıdır\./);
});

test("a page from last year does not surprise the browser, and shows the year of today", (t) => {
  const { env } = loadModule("next.config.ts").default;
  assert.equal(env.BLUEDECK_YEAR, String(new Date().getFullYear()));

  t.mock.timers.enable({ apis: ["Date"], now: new Date(2027, 0, 1, 1) });
  const known = process.env.BLUEDECK_YEAR;
  t.after(() => {
    if (known === undefined) delete process.env.BLUEDECK_YEAR;
    else process.env.BLUEDECK_YEAR = known;
  });
  process.env.BLUEDECK_YEAR = "2026";
  // What the server has drawn, and the browser has to draw first.
  assert.match(frame("SiteFooter").text, /© 2026 BlueDeck\./);
  // Then the device says what it knows.
  const page = stage();
  const { SiteFooter } = loadModule("app/components/site/SiteFooter.tsx", {
    react: page.react,
    "app/components/LanguageProvider.tsx": {
      useLanguage: () => ({ language: "en" }),
    },
  });
  const lines = partsOf(page.show(SiteFooter).now)
    .filter(({ type }) => type === "p")
    .map(({ props }) => [props.children].flat().join(""));
  assert.ok(lines.includes("© 2027 BlueDeck. All rights reserved."), lines);
});
