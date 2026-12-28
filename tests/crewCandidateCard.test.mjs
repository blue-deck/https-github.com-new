import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { drawing, links, readable } from "./helpers/drawing.mjs";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

const candidate = {
  displayName: "M•••• I••••",
  initials: "MI",
  profilePhotoUrl: "",
  currentPosition: "Stewardess",
  nationality: "🇹🇷 Türkiye",
  experienceYears: 2.5,
  yachtExperienceYears: 2.5,
  otherExperienceYears: 0,
  premiumProfile: true,
  availabilityStatus: "Available",
};

const texts = {
  nameLocked: "Name hidden",
  crewMember: "Crew member",
  premium: "Complete profile",
  nationality: "Nationality",
  notProvided: "Not provided",
  availableToStart: "Can start",
  experience: "Experience",
  lessThanOneYear: "Less than 1 year",
  years: "years",
  noExperience: "No experience yet",
  viewProfile: "View profile",
};

function card(change = {}, { language = "en", copy = texts } = {}) {
  return drawing({ language }).draw(
    "app/components/CrewCandidatePresentation.tsx",
    "CrewCandidateCard",
    {
      candidate: { ...candidate, ...change },
      availabilityValue: change.availabilityStatus === "" ? "" : "Available",
      copy,
      profileHref: "/find-crew/3A77719F",
      language,
    },
  );
}

test("a crew card tells who it is, when they can start and what they have done", () => {
  const html = card();
  const text = readable(html);
  assert.match(text, /M•••• I•••• — Name hidden/);
  assert.match(text, /Stewardess/);
  assert.match(text, /Complete profile/);
  assert.match(text, /Nationality 🇹🇷 Türkiye/);
  assert.match(text, /Can start Available/);
  assert.match(text, /Experience Yacht: 2\+ years/);
  assert.equal(html.match(/<dt>/g).length, 3);
  assert.deepEqual(links(html), [["View profile", "/find-crew/3A77719F"]]);
  assert.match(html, /aria-label="View profile: M•••• I••••"/);
});

test("a crew card says plainly what is missing", () => {
  const text = readable(
    card({
      currentPosition: "",
      nationality: "",
      availabilityStatus: "",
      experienceYears: 0,
      yachtExperienceYears: 0,
      premiumProfile: false,
    }),
  );
  assert.match(text, /Crew member/);
  assert.match(text, /Nationality Not provided/);
  assert.match(text, /Can start Not provided/);
  assert.match(text, /Experience No experience yet/);
  assert.doesNotMatch(text, /Complete profile/);
});

test("a crew card speaks the language of the page", () => {
  const text = readable(card({}, { language: "tr" }));
  assert.match(text, /Hostes/);
  assert.match(text, /Yat: 2\+ yıl/);
  assert.doesNotMatch(text, /Stewardess|Yacht:/);
});

test("the name stays shortened wherever the directory lists people", async () => {
  const data = await source("app/lib/findCrewData.ts");
  assert.match(data, /displayName: maskedPersonName\(rawName\)/);
  assert.doesNotMatch(card(), /@|tel:|mailto:/);
});

function cssRule(styles, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rule = styles.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`));
  assert.ok(rule, `missing scoped CSS rule: ${selector}`);
  return rule[1];
}

test("directory cards use a porcelain surface with a navy profile action", async () => {
  const [styles, jobStyles] = await Promise.all([
    source("app/components/CrewCandidateCard.module.css"),
    source("app/[lang]/jobs/PublicJobListingCard.module.css"),
  ]);
  const outer = cssRule(styles, ".card");
  const header = cssRule(styles, ".header");
  const facts = cssRule(styles, ".facts");

  assert.match(outer, /overflow:\s*hidden/);
  assert.match(outer, /border-radius:/);
  const navy = /--card-navy:\s*([^;]+)/;
  assert.equal(
    outer.match(navy)?.[1],
    jobStyles.match(navy)?.[1],
    "crew and job cards share one navy",
  );
  assert.match(outer, /background(?:-color)?:\s*var\(--card-surface\)/);
  assert.match(outer, /color:\s*var\(--card-navy\)/);
  assert.match(outer, /--card-surface:\s*#fff/);
  assert.doesNotMatch(facts, /background(?:-color)?:/);
  assert.match(
    cssRule(styles, ".action"),
    /background(?:-color)?:\s*var\(--card-navy\)/,
  );
  assert.match(cssRule(styles, ".action"), /color:\s*#fff/);
  assert.doesNotMatch(header, /border-radius|box-shadow|margin(?:-bottom)?:/);
  assert.doesNotMatch(facts, /border-radius|box-shadow/);
  assert.match(facts, /margin:\s*0;/);
  assert.doesNotMatch(styles, /(?:linear|radial|conic)-gradient/);
});

test("crew identity and three facts align horizontally when the card has room", async () => {
  const styles = await source("app/components/CrewCandidateCard.module.css");
  const outer = cssRule(styles, ".card");
  const facts = cssRule(styles, ".facts");

  assert.match(outer, /container-type:\s*inline-size/);
  assert.match(
    facts,
    /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
  );
  assert.match(
    styles,
    /@container \(min-width: 680px\)[\s\S]*?\.content\s*\{[^}]*grid-template-columns:[^;]+max-content/,
  );
  assert.match(
    styles,
    /@container \(min-width: 960px\)[\s\S]*?\.content\s*\{[^}]*grid-template-columns:[^;]+max-content/,
  );
  assert.doesNotMatch(styles, /grid-column:\s*1\s*\/\s*-1/);
  assert.match(styles, /overflow-wrap:\s*anywhere/);
});
