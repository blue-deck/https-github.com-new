import assert from "node:assert/strict";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const { areaState } = loadModule("app/[lang]/dashboard/areaState.ts");
const overviewAddress = "/api/account/overview";
const unread = "/api/notifications/unread";
const administration = "/api/admin/overview";

/** What the account has, unless a test says something else. */
const overview = (change) => ({
  invitations: [],
  toDo: 0,
  profile: { completion: 62, complete: false },
  yachts: [],
  ...change,
});

/** The dashboard of this account, with what has been loaded for it. */
function dashboard(account, { answers = {}, language = "en" } = {}) {
  const { draw, requested } = drawing({
    language,
    account,
    answers,
    mocks: { "next/image": { __esModule: true, default: () => null } },
  });
  const html = draw("app/[lang]/dashboard/DashboardPage.tsx", "DashboardPage");
  return {
    html,
    text: readable(html),
    tiles: links(html),
    places: links(html).map(([, href]) => href),
    actions: buttons(html),
    requested,
  };
}

/** What one area says about itself. */
const state = (name, known, language = "tr") =>
  areaState(name, { overview: overview(), ...known }, language);

test("everybody finds what their account can do, and nothing else", () => {
  const of = (role, person) => dashboard(signedIn(role, {}, person)).places;
  for (const role of ["crew", "captain"]) {
    assert.deepEqual(
      of(role),
      ["/yachts", "/crew/tasks", "/profile", "/profile/cv", "/messages"],
      role,
    );
  }
  for (const role of ["owner", "management"]) {
    assert.deepEqual(of(role), ["/yachts", "/messages"], role);
  }
  assert.deepEqual(of("owner", { isAdmin: true }), [
    "/yachts",
    "/messages",
    "/admin",
  ]);
});

test("the dashboard begins with whose account it is", () => {
  const captain = dashboard(signedIn("captain"));
  assert.match(captain.html, /<h1[^>]*>Elif Kaya<\/h1>/);
  assert.match(captain.text, /^EK Elif Kaya Captain Crew ID BDTEST01 /);
  assert.deepEqual(captain.actions, [
    "Add your photo",
    "Copy your Crew ID BDTEST01",
  ]);
  // What somebody does says more than the kind of the account.
  const chef = dashboard(signedIn("crew", { position: "Chef" }), {
    language: "tr",
  });
  assert.match(chef.text, /^EK Elif Kaya Şef Crew ID/);

  // Nobody has given a name yet.
  const nameless = dashboard(signedIn("crew", {}, { name: "" }));
  assert.match(nameless.html, /<h1[^>]*>member@example\.invalid<\/h1>/);
  // Owners are not found by a Crew ID.
  const owner = dashboard(signedIn("owner"));
  assert.doesNotMatch(owner.text, /Crew ID/);
});

test("with a single yacht the dashboard leads right to it", () => {
  const first = (...yachts) =>
    dashboard(signedIn("crew", { yachts }), { language: "tr" }).tiles[0];
  const one = { id: "Y1", name: "M/Y Aurora" };
  assert.deepEqual(first(one), ["Yatım", "/yachts/Y1"]);
  assert.deepEqual(first(one, { ...one, id: "Y2" }), ["Yatlarım", "/yachts"]);
});

test("only administrators ask what waits for them", () => {
  const asked = (person) =>
    dashboard(signedIn("owner", {}, person)).requested.includes(administration);
  assert.equal(asked({}), false);
  assert.equal(asked({ isAdmin: true }), true);
});

test("every area says what is in it and what waits there", () => {
  const { tiles } = dashboard(signedIn("captain", {}, { isAdmin: true }), {
    language: "tr",
    answers: {
      [overviewAddress]: overview({
        yachts: ["M/Y Aurora", "S/Y Rüzgâr"],
        toDo: 3,
      }),
      [unread]: { conversations: 3, notifications: 0 },
      [administration]: { reports: 1, messages: 0, siteErrors: 0 },
    },
  });
  assert.deepEqual(
    tiles.map(([text]) => text),
    [
      "Yatlarım M/Y Aurora, S/Y Rüzgâr",
      "Görevlerim 3 yapılacak Size verilen listeler ve işler",
      "Profilim %62 tamamlandı",
      "CV’m Yazdırmaya ve PDF olarak indirmeye hazır",
      "Mesajlar 3 yeni Okunmamış mesajınız var",
      "Yönetim 1 şikâyet Şikâyetler, mesajlar ve blog",
    ],
  );
});

test("an empty area says how to begin", () => {
  for (const [name, tr, en] of [
    ["yachts", "Henüz yat yok", "No yacht yet"],
    ["tasks", "Şu anda yapılacak yok", "Nothing to do right now"],
  ]) {
    assert.equal(state(name).text, tr);
    assert.equal(state(name).waits, undefined, name);
    assert.equal(state(name, {}, "en").text, en);
  }
  const none = { reports: 0, messages: 0, siteErrors: 0 };
  assert.equal(
    state("administration", { administration: none }).text,
    "Bekleyen bir şey yok",
  );
});

test("what waits longest for an administrator is said first", () => {
  const said = (reports, messages, siteErrors) => {
    const { text, waits } = state("administration", {
      administration: { reports, messages, siteErrors },
    });
    return [waits, text];
  };
  const about = "Şikâyetler, mesajlar ve blog";
  assert.deepEqual(said(2, 5, 0), ["2 şikâyet", about]);
  assert.deepEqual(said(0, 5, 0), ["5 mesaj", about]);
  assert.deepEqual(said(0, 1, 4), ["1 mesaj", "4 site hatası"]);
  assert.deepEqual(said(0, 0, 4), [undefined, "4 site hatası"]);
});

test("numbers are said the way people say them", () => {
  const known = {
    unread: { conversations: 1 },
    administration: { reports: 2, messages: 3, siteErrors: 1 },
    overview: overview({
      yachts: ["A", "B", "C"],
      profile: { completion: 100, complete: true },
    }),
  };
  const said = (name, language) => {
    const { text, waits } = state(name, known, language);
    return [text, waits];
  };
  assert.deepEqual(said("yachts", "en"), ["3 yachts", undefined]);
  assert.deepEqual(said("messages", "en"), [
    "You have unread messages",
    "1 new",
  ]);
  assert.deepEqual(said("administration", "en"), ["1 site error", "2 reports"]);
  assert.deepEqual(said("profile", "en"), ["Complete profile", undefined]);
});

test("without an answer an area says what it is for", () => {
  const account = signedIn("captain");
  const waiting = dashboard(account);
  // Grey lines hold the place; nothing is said that may turn out wrong.
  assert.equal(waiting.tiles[0][0], "My yachts");

  const { MemberApiError } = drawing();
  const failed = dashboard(account, {
    answers: { [overviewAddress]: new MemberApiError("No", 503, "") },
  });
  assert.equal(failed.tiles[0][0], "My yachts Everything on board");
  // One part that could not be read says so little as well.
  assert.equal(
    state("profile", { overview: overview({ profile: null }) }).text,
    "Bilgileriniz ve sertifikalarınız",
  );
});

test("whatever waits for a yes or a no is answered right here", () => {
  const { text, actions } = dashboard(signedIn("crew"), {
    language: "tr",
    answers: {
      [overviewAddress]: overview({
        invitations: [
          {
            token: "t1",
            yachtName: "M/Y Aurora",
            captainName: "Kaan Demir",
            position: "Chef",
            expiresAt: "2027-01-10T09:00:00Z",
          },
        ],
      }),
    },
  });
  assert.match(text, /M\/Y Aurora .*Kaan Demir/);
  assert.ok(actions.includes("Yata katıl") && actions.includes("Reddet"));
});

test("an account that is not known yet is not guessed", () => {
  const waiting = dashboard({ status: "checking" });
  assert.match(waiting.html, /aria-busy="true"/);
  assert.match(waiting.html, /<h1[^>]*>Dashboard<\/h1>/);
  assert.deepEqual(waiting.places, []);

  // There is a way to try again, and no way out by mistake.
  const failed = dashboard({ status: "unavailable" });
  assert.deepEqual(failed.actions, ["Try again"]);
  assert.deepEqual(failed.places, []);
});
