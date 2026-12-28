import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  buttons,
  drawing,
  links,
  readable,
  signedIn,
} from "./helpers/drawing.mjs";

const profile = {
  crewId: "3A77719F",
  publicCrewId: "3A77719F",
  portalAvailable: true,
  displayName: "M•••• I••••",
  initials: "MI",
  profilePhotoUrl: "",
  currentPosition: "Stewardess",
  availabilityStatus: "Available",
  premiumProfile: false,
  experienceYears: 2,
  yachtExperienceYears: 2,
  otherExperienceYears: 0,
  referenceCount: 1,
  professionalSummary: "Two seasons on a Benetti.",
  galleryPhotos: [],
  nationality: "🇹🇷 Türkiye",
  location: "",
  skills: [],
  characteristics: [],
  seekingPositions: ["Chief Stewardess"],
  workPreferences: [],
  employmentTypes: [],
  preferredLocations: [],
  languages: [],
  hasTeamCouple: false,
};

function page(account, { change = {}, language = "en" } = {}) {
  return drawing({
    language,
    account,
    answers: { "/api/find-crew/saved": { crew: [], hidden: 0 } },
  }).draw("app/[lang]/find-crew/[crewId]/PublicCrewProfile.tsx", "PublicCrewProfile", {
    profile: { ...profile, ...change },
  });
}

function view(props = {}, language = "en") {
  const { personal, change, ...rest } = props;
  return drawing({ language }).draw(
    "app/components/CrewCandidatePresentation.tsx",
    "CrewProfileView",
    { profile: { ...profile, ...change }, personal, ...rest },
  );
}

const personal = {
  gender: "Female",
  maritalStatus: "Single",
  heightCm: 172,
  weightKg: 61,
  smoker: "No",
  visibleTattoos: "",
};

// Everybody can report a profile and block the person.
const safety = ["Report", "Block"];

test("a visitor reads the profile and learns who sees the rest", () => {
  const html = page(null);
  const text = readable(html);
  assert.match(html, /<h1[^>]*>M•••• I••••<\/h1>/);
  assert.equal(html.match(/<h1\b/g).length, 1);
  assert.match(text, /Two seasons on a Benetti\./);
  assert.match(text, /Can start Available/);
  assert.match(text, /shown only to captain and yacht accounts/);
  assert.ok(
    links(html).some(
      ([label, address]) =>
        label === "Log in" && address === "/login?next=%2Ffind-crew%2F3A77719F",
    ),
  );
  assert.deepEqual(buttons(html), ["Save", ...safety]);
});

test("only an account with yachts is offered to invite and to save", () => {
  assert.deepEqual(buttons(page(signedIn("captain"))), [
    "Invite to my yacht",
    "Save",
    ...safety,
  ]);
  const crew = page(signedIn("crew"));
  assert.deepEqual(buttons(crew), safety);
  assert.match(readable(crew), /shown only to captain and yacht accounts/);
  assert.doesNotMatch(readable(crew), /Log in/);
  assert.doesNotMatch(
    readable(page(signedIn("captain"))),
    /shown only to captain/,
  );
});

test("a CV that cannot be opened is not offered", () => {
  const html = page(null, { change: { portalAvailable: false } });
  assert.doesNotMatch(readable(html), /Open CV/);
  assert.match(readable(html), /cannot be opened at the moment/);
  assert.ok(links(page(null)).some(([label]) => label === "Open CV"));
});

test("personal details appear only when the server released them", () => {
  const withDetails = readable(view({ personal }));
  assert.match(withDetails, /Gender Female/);
  assert.match(withDetails, /Height 172 cm/);
  assert.match(withDetails, /Weight 61 kg/);
  // What was left empty takes no room.
  assert.doesNotMatch(withDetails, /Visible tattoos|Location/);

  const without = readable(view());
  assert.doesNotMatch(without, /Gender|Height|Weight|Smoker|Marital/);
  assert.match(without, /Nationality 🇹🇷 Türkiye/);
});

test("sections without content are left out", () => {
  const empty = readable(
    view({ change: { nationality: "", seekingPositions: [] } }),
  );
  assert.doesNotMatch(
    empty,
    /Personal details|Languages|Skills and wishes|Photos/,
  );
  const full = readable(
    view({
      change: {
        languages: [{ name: "English", level: "Fluent" }],
        skills: ["Silver service"],
      },
    }),
  );
  assert.match(full, /Languages English Fluent/);
  assert.match(full, /Skills Silver service/);
  assert.match(full, /Looking for Chief Stewardess/);
});

test("the whole profile speaks Turkish", () => {
  const text = readable(
    view({ personal, change: { hasTeamCouple: true } }, "tr"),
  );
  assert.match(text, /Hostes/);
  assert.match(text, /Cinsiyet Kadın/);
  assert.match(text, /Medeni durum Bekâr/);
  assert.match(text, /Çift veya ekip Onaylı bağlantı/);
  assert.doesNotMatch(text, /Female|Single|Stewardess|Team\/Couple/);
});

test("a confirmed couple is named without telling who the other one is", async () => {
  const text = readable(view({ change: { hasTeamCouple: true } }));
  assert.match(text, /Couple or team Confirmed connection/);
  assert.doesNotMatch(readable(view()), /Couple or team/);

  const [dataSource, presentation] = await Promise.all(
    ["app/lib/findCrewData.ts", "app/components/CrewCandidatePresentation.tsx"]
      .map((path) => new URL(`../${path}`, import.meta.url))
      .map((file) => readFile(file, "utf8")),
  );
  assert.match(dataSource, /hasTeamCouple: teamCoupleUserIds\.has\(userId\)/);
  assert.doesNotMatch(presentation, /teamCoupleMembers|relationshipId/);
});
