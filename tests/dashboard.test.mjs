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
  deck: { yachts: [], toDo: 0 },
  profile: { completion: 62, complete: false, availability: "Available" },
  photos: 0,
  applications: 0,
  team: { requests: [], names: [] },
  yachts: [],
  jobPosts: { online: 0, fresh: 0 },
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
  const of = (role, more, person) =>
    dashboard(signedIn(role, more, person)).places;
  const work = [
    "/crew/tasks",
    "/profile",
    "/my-blue",
    "/portal/applications",
    "/portal/team",
  ];
  const hiring = ["/yachts", "/hiring"];
  assert.deepEqual(of("crew"), [...work, "/messages"]);
  assert.deepEqual(of("captain"), [...hiring, ...work, "/messages"]);
  for (const role of ["owner", "management"]) {
    assert.deepEqual(of(role), [...hiring, "/messages"], role);
  }
  assert.deepEqual(of("owner", {}, { isAdmin: true }), [
    ...hiring,
    "/messages",
    "/admin",
  ]);
  // The job posts stay within reach while new ones are paused.
  assert.ok(of("captain", { canPostJobs: false }).includes("/hiring"));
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
        jobPosts: { online: 1, fresh: 2 },
        deck: {
          yachts: [{ name: "M/Y Deniz", position: "Captain" }],
          toDo: 3,
        },
        photos: 6,
        applications: 2,
        team: { requests: [], names: ["Mert Işık"] },
      }),
      [unread]: { conversations: 3, notifications: 0 },
      [administration]: { reports: 1, messages: 0, siteErrors: 0 },
    },
  });
  assert.deepEqual(
    tiles.map(([text]) => text),
    [
      "Yatlarım M/Y Aurora, S/Y Rüzgâr",
      "İlanlarım 2 yeni 1 ilan yayında",
      "Güvertem 3 yapılacak M/Y Deniz · Kaptan",
      "Profilim Müsait · %62 tamamlandı",
      "Fotoğraflarım 6 fotoğraf",
      "Başvurularım 2 başvuru sürüyor",
      "Çift veya ekip Mert Işık",
      "Mesajlar 3 yeni Okunmamış mesajınız var",
      "Yönetim 1 şikâyet Şikâyetler, mesajlar ve blog",
    ],
  );
});

test("an empty area says how to begin", () => {
  for (const [name, tr, en] of [
    ["yachts", "İlk yatınızı ekleyin", "Add your first yacht"],
    ["jobPosts", "Yayında ilan yok", "No job post online"],
    ["deck", "Henüz bir yatta değilsiniz", "Not on a yacht yet"],
    ["photos", "İlk fotoğrafınızı ekleyin", "Add your first photo"],
    ["applications", "Süren başvurunuz yok", "Nothing in progress"],
    ["team", "İlanlara birlikte başvurun", "Apply for jobs together"],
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
      jobPosts: { online: 2, fresh: 0 },
      profile: { completion: 100, complete: true, availability: "" },
      photos: 1,
      team: { requests: [{}], names: ["Mert Işık", "Elif Kaya", "Jo Miller"] },
    }),
  };
  const said = (name, language) => {
    const { text, waits } = state(name, known, language);
    return [text, waits];
  };
  assert.deepEqual(said("yachts", "en"), ["3 yachts", undefined]);
  assert.deepEqual(said("jobPosts", "en"), ["2 job posts online", undefined]);
  assert.deepEqual(said("photos", "en"), ["1 photo", undefined]);
  assert.deepEqual(said("team", "en"), ["3 people", "1 request"]);
  assert.deepEqual(said("team", "tr"), ["3 kişi", "1 istek"]);
  assert.deepEqual(said("messages", "en"), [
    "You have unread messages",
    "1 new",
  ]);
  assert.deepEqual(said("administration", "en"), ["1 site error", "2 reports"]);
  assert.match(said("profile", "en")[0], /Complete profile$/);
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
  assert.equal(failed.tiles[0][0], "My yachts Crew, checklists and documents");
  // One part that could not be read says so little as well.
  assert.equal(
    state("photos", { overview: overview({ photos: null }) }).text,
    "Profilinizdeki fotoğraflar",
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
        team: {
          names: [],
          requests: [
            {
              relationshipId: "r1",
              version: 1,
              publicCrewId: "3A77719F",
              fullName: "Mert Işık",
              currentPosition: "Chief Steward",
              accountRole: "crew",
              isAvailable: true,
              invitedAt: "2026-12-20T09:00:00Z",
            },
          ],
        },
      }),
    },
  });
  assert.match(text, /M\/Y Aurora .*Kaan Demir/);
  assert.match(
    text,
    /Mert Işık İlanlara sizinle birlikte başvurmak istiyor\. .*Crew ID 3A77719F/,
  );
  assert.ok(actions.includes("Kabul et") && actions.includes("Reddet"));
  assert.match(text, /Çift veya ekip 1 istek/);
});

test("a member is told when the profile was taken down", () => {
  const hidden = dashboard(signedIn("crew", { profileHidden: true }));
  assert.match(hidden.text, /not shown at the moment .* Contact support/);
  assert.ok(hidden.places.includes("/support"));
  assert.doesNotMatch(
    dashboard(signedIn("crew")).text,
    /not shown at the moment/,
  );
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
