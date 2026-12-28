import assert from "node:assert/strict";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";

const workspace = "/api/crew/workspace";
const unread = "/api/notifications/unread";
const overview = "/api/admin/overview";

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
    places: links(html).map(([, href]) => href),
    actions: buttons(html),
    requested,
  };
}

const crewPlaces = ["/crew/tasks", "/profile", "/my-blue"];

test("everybody finds what their account can do, and nothing else", () => {
  const of = (role, more, person) =>
    dashboard(signedIn(role, more, person)).places;
  assert.deepEqual(of("crew"), [
    ...crewPlaces,
    "/portal/applications",
    "/messages",
  ]);
  assert.deepEqual(of("captain"), [
    ...crewPlaces,
    "/yachts",
    "/hiring",
    "/portal/applications",
    "/messages",
  ]);
  for (const role of ["owner", "management"]) {
    assert.deepEqual(of(role), ["/yachts", "/hiring", "/messages"], role);
  }
  assert.deepEqual(of("owner", {}, { isAdmin: true }), [
    "/yachts",
    "/hiring",
    "/messages",
    "/admin",
  ]);
  // The job posts stay within reach while new ones are paused.
  assert.ok(of("captain", { canPostJobs: false }).includes("/hiring"));
});

test("the dashboard begins with whose account it is", () => {
  const { text, actions, html } = dashboard(signedIn("captain"));
  const order = ["Elif Kaya", "Captain", "Team/Couple", "My Deck"];
  const places = order.map((part) => text.indexOf(part));
  assert.ok(!places.includes(-1), text);
  assert.deepEqual(
    [...places].sort((a, b) => a - b),
    places,
  );
  assert.equal(actions[0], "Add your photo");
  assert.match(html, /<h1[^>]*>Dashboard<\/h1>/);

  // Nobody has given a name yet.
  const nameless = dashboard(signedIn("crew", {}, { name: "" }));
  assert.match(nameless.text, /member@example\.invalid/);
  // Partners are for people who apply for jobs.
  const owner = dashboard(signedIn("owner"));
  assert.doesNotMatch(owner.text, /Team\/Couple/);
  assert.ok(!owner.requested.includes(workspace));
});

test("the dashboard says where something waits", () => {
  const { text } = dashboard(signedIn("captain", {}, { isAdmin: true }), {
    language: "tr",
    answers: {
      [workspace]: {
        workspace: {
          invitations: [],
          yachts: [{ name: "M/Y Aurora", position: "Captain" }],
          checklists: [{}, {}],
        },
      },
      [unread]: { conversations: 3, notifications: 0 },
      [overview]: { reports: 1, siteErrors: 0 },
    },
  });
  assert.match(text, /2 yapılacak M\/Y Aurora · Kaptan/);
  assert.match(text, /Mesajlar 3 yeni/);
  assert.match(text, /1 şikâyet/);
});

test("a member is told when the profile was taken down", () => {
  assert.match(
    dashboard(signedIn("crew", { profileHidden: true })).text,
    /not shown at the moment/,
  );
  assert.doesNotMatch(
    dashboard(signedIn("crew")).text,
    /not shown at the moment/,
  );
});

test("an account that is not known yet is not guessed", () => {
  const waiting = dashboard({ status: "checking" });
  assert.match(waiting.html, /aria-busy="true"/);
  assert.deepEqual(waiting.places, []);

  // There is a way to try again, and no way out by mistake.
  const failed = dashboard({ status: "unavailable" });
  assert.deepEqual(failed.actions, ["Try again"]);
  assert.deepEqual(failed.places, []);
});
