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
  nationality: "Turkey",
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

const cv = "/api/crew/3A77719F/cv?view=access";

function page(account, { change = {}, language = "en", answers } = {}) {
  return drawing({
    language,
    account,
    answers: { "/api/find-crew/saved": { crew: [], hidden: 0 }, ...answers },
    mocks: {
      "app/components/site/SiteFooter.tsx": { SiteFooter: () => null },
    },
  }).draw(
    "app/[lang]/find-crew/[crewId]/PublicCrewProfile.tsx",
    "PublicCrewProfile",
    { profile: { ...profile, ...change } },
  );
}

function view(props = {}, language = "en") {
  const { personal, change, ...rest } = props;
  return drawing({ language }).draw(
    "app/components/CrewProfileView.tsx",
    "CrewProfileView",
    { profile: { ...profile, ...change }, personal, side: null, ...rest },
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
  // Without a name to show, the position is what the page is about.
  assert.match(html, /<h1[^>]*>Stewardess<\/h1>/);
  assert.equal(html.match(/<h1\b/g).length, 1);
  assert.match(
    text,
    /M•••• I•••• Available 🇹🇷 Turkey 2\+ years on yachts 1 reference/,
  );
  assert.match(html, /aria-label="The full name is hidden"/);
  assert.match(text, /About Two seasons on a Benetti\./);
  assert.match(text, /shown only to captain and yacht accounts/);
  assert.ok(
    links(html).some(
      ([label, address]) =>
        label === "Log in" && address === `/login?next=%2Ffind-crew%2F3A77719F`,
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

test("the own profile leads to where it is written", () => {
  const html = page(signedIn("captain", { crewId: "3a77719f" }));
  assert.ok(
    links(html).some(
      ([label, address]) =>
        label === "Edit my profile" && address === "/profile",
    ),
  );
  // Nobody reports or blocks themselves.
  assert.deepEqual(buttons(html), ["Invite to my yacht", "Save"]);
});

test("the CV opens for those who may see it; the others learn how", () => {
  const open = (account, answer) => {
    const answers = answer === undefined ? {} : { [cv]: answer };
    const html = page(account, { answers });
    return [
      links(html).find(([label]) => label === "Open CV")[1],
      /opens for you when this person applies/.test(readable(html)),
    ];
  };
  const { MemberApiError } = drawing();
  const refused = (code) => new MemberApiError("Refused", 403, code);
  assert.deepEqual(open(null), ["/signup?next=%2Ffind-crew%2F3A77719F", false]);
  assert.deepEqual(open(signedIn("captain"), { access: "allowed" }), [
    "/crew/3A77719F",
    false,
  ]);
  assert.deepEqual(open(signedIn("captain"), refused("pricing")), [
    "/pricing",
    true,
  ]);
  // Somebody who posts no jobs gets no applications either.
  assert.deepEqual(open(signedIn("crew"), refused("pricing")), [
    "/pricing",
    false,
  ]);
  // Not known yet, or BlueDeck cannot be reached: the CV asks again itself.
  for (const answer of [undefined, new MemberApiError("Lost", 0, "")]) {
    assert.deepEqual(open(signedIn("captain"), answer), [
      "/crew/3A77719F",
      false,
    ]);
  }
});

test("whether a visitor may open a CV is not even asked", () => {
  const visitor = drawing();
  const draw = ({ draw: show }) =>
    show("app/components/OpenCvButton.tsx", "OpenCvButton", {
      crewId: "3A77719F",
    });
  draw(visitor);
  assert.deepEqual(visitor.requested, [null]);
  const member = drawing({ account: signedIn("crew"), language: "tr" });
  assert.deepEqual(links(draw(member)), [["CV’yi aç", "/crew/3A77719F"]]);
  assert.deepEqual(member.requested, [cv]);
});

test("a CV that cannot be opened is not offered", () => {
  const html = page(null, { change: { publicCrewId: "" } });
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
  assert.match(without, /Nationality 🇹🇷 Turkey/);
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
  assert.match(text, /Hostes .*Müsait 🇹🇷 Türkiye Yatta 2\+ yıl 1 referans/);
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
    ["app/lib/findCrewData.ts", "app/components/CrewProfileView.tsx"]
      .map((path) => new URL(`../${path}`, import.meta.url))
      .map((file) => readFile(file, "utf8")),
  );
  assert.match(dataSource, /hasTeamCouple: teamCoupleUserIds\.has\(userId\)/);
  assert.doesNotMatch(presentation, /teamCoupleMembers|relationshipId/);
});

test("an employer who knows the name sees it first", () => {
  const known = view({ change: { displayName: "Mert Işık" } });
  assert.match(known, /<h1[^>]*>Mert Işık<\/h1><p>Stewardess<\/p>/);
  assert.doesNotMatch(known, /name is hidden/);
  const nothingChosen = view({
    nameHidden: true,
    change: { currentPosition: "" },
  });
  assert.match(nothingChosen, /<h1[^>]*>Yacht crew<\/h1>/);
});

test("the portrait and every photo can be opened", () => {
  const link = (name) => `/api/photos/${name}`;
  const html = view({
    change: {
      profilePhotoUrl: link("portrait"),
      galleryPhotos: [link("one"), link("two")],
    },
  });
  assert.deepEqual(buttons(html), [
    "Open the photo",
    "Open photo 1 of 2",
    "Open photo 2 of 2",
  ]);
  assert.match(html, /src="\/api\/photos\/portrait\?size=small"/);
  assert.match(html, /src="\/api\/photos\/one\?size=medium"/);
  // Somebody without a photo is shown by their initials, not by a button.
  assert.match(readable(view()), /^MI M••••/);
  assert.deepEqual(buttons(view()), []);
});
