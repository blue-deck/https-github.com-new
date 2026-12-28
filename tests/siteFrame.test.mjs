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
import { stage } from "./helpers/hooks.mjs";
import { loadModule } from "./helpers/loadModule.mjs";
import { pageExists } from "./helpers/pages.mjs";

const { areas, isCurrent, memberAreas, memberTabs } = loadModule(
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
  assert.equal(areas.deck.tr, "Güvertem");
});

test("a member finds what the account can do, and nothing else", () => {
  const of = (role, more, isAdmin = false) =>
    memberAreas(signedIn(role, more).capabilities, isAdmin);
  const own = ["deck", "profile", "photos", "applications", "team"];
  assert.deepEqual(of("crew"), ["dashboard", ...own, "messages"]);
  assert.deepEqual(of("captain"), [
    "dashboard",
    "yachts",
    "jobPosts",
    ...own,
    "messages",
  ]);
  for (const role of ["owner", "management"]) {
    assert.deepEqual(
      of(role, {}, true),
      ["dashboard", "yachts", "jobPosts", "messages", "administration"],
      role,
    );
  }
  // The job posts stay within reach while new ones are paused.
  assert.ok(of("captain", { canPostJobs: false }).includes("jobPosts"));
  // What is not known yet is not guessed.
  assert.deepEqual(memberAreas(null, false), ["dashboard", "messages"]);
});

test("the five places at the bottom of a phone fit the account", () => {
  const of = (role) => memberTabs(signedIn(role).capabilities);
  assert.deepEqual(of("crew"), [
    "dashboard",
    "jobs",
    "deck",
    "profile",
    "messages",
  ]);
  for (const role of ["captain", "owner", "management"]) {
    assert.deepEqual(
      of(role),
      ["dashboard", "yachts", "jobPosts", "crew", "messages"],
      role,
    );
  }
  assert.deepEqual(memberTabs(null), [
    "dashboard",
    null,
    null,
    null,
    "messages",
  ]);
});

test("an area is current on its own pages only", () => {
  assert.ok(isCurrent("/jobs", "jobs"));
  assert.ok(isCurrent("/jobs/1", "jobs"));
  assert.ok(isCurrent("/crew/tasks/yachts/1", "deck"));
  assert.ok(!isCurrent("/jobseekers", "jobs"));
  assert.ok(!isCurrent("/", "jobs"));
});

test("the header shows visitors the way in and members their areas", () => {
  const site = ["/jobs", "/find-crew"];
  const visitor = frame("SiteHeader", { user: "", language: "tr" });
  assert.deepEqual(visitor.places, [
    "#main-content",
    "/",
    ...site,
    "/yacht-os",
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
    ...site,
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
  assert.deepEqual(only("member"), ["/dashboard", "/messages"]);
  assert.deepEqual(only("visitor"), ["/yacht-os", "/about"]);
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
    "/jobs",
    "/find-crew",
    "/settings",
    "/support",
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
  let pathname = "/jobs";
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
  pathname = "/jobs";
  menu.again();
  assert.equal(menu.now.isOpen, false, "going back does not open it again");
});

test("the bar at the bottom of a phone is for members", () => {
  const tabs = (more) =>
    frame("MemberTabs", { address: "/dashboard", ...more });
  const crew = tabs({
    user: userId,
    account: signedIn("crew"),
    language: "tr",
    answers: { [unread]: { conversations: 12, notifications: 0 } },
  });
  assert.deepEqual(crew.links, [
    ["Panel", "/dashboard"],
    ["İş Bul", "/jobs"],
    ["Güvertem", "/crew/tasks"],
    ["Profilim", "/profile"],
    ["9+ Mesajlar", "/messages"],
  ]);
  assert.match(crew.html, /aria-label="Mesajlar, 12 yeni"/);
  assert.match(crew.html, /aria-current="page" href="\/dashboard"/);

  // Its place is there before anybody is known, and not for visitors.
  const early = tabs();
  assert.match(early.html, /data-site-tabs/);
  assert.deepEqual(early.places, []);
  assert.equal(tabs({ user: "" }).html, "");
  // The two that everybody has do not wait for the account.
  assert.deepEqual(
    tabs({ user: userId, account: { status: "checking" } }).places,
    ["/dashboard", "/messages"],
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
