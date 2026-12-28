import assert from "node:assert/strict";
import test from "node:test";
import { jobRow } from "./helpers/jobs.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const { crewFacts } = loadModule("app/components/crewFacts.ts");
const { jobFacts } = loadModule("app/[lang]/jobs/jobFacts.ts");
const { publicJobPostFromRow } = loadModule("app/lib/jobPostsServer.ts");

const person = {
  availabilityStatus: "In 1 month",
  nationality: "Turkey",
  experienceYears: 8.6,
  yachtExperienceYears: 8.6301,
  otherExperienceYears: 1.4602,
  referenceCount: 2,
  premiumProfile: true,
};
const words = (facts) => facts.map(({ label }) => label);

test("somebody is told in a few words, in both languages", () => {
  assert.deepEqual(words(crewFacts(person, "tr")), [
    "1 ay içinde müsait",
    "🇹🇷 Türkiye",
    "Yatta 8+ yıl",
    "Yat dışında 1+ yıl",
    "2 referans",
    "Eksiksiz profil",
  ]);
  assert.deepEqual(words(crewFacts({ ...person, referenceCount: 1 }, "en")), [
    "Available in 1 month",
    "🇹🇷 Turkey",
    "8+ years on yachts",
    "1+ years in other work",
    "1 reference",
    "Complete profile",
  ]);
});

test("nothing is said about what is not known", () => {
  const empty = {
    nationality: "",
    experienceYears: 0,
    premiumProfile: false,
  };
  assert.deepEqual(crewFacts(empty, "en"), []);
  // An application knows the years on yachts only as a whole number.
  assert.deepEqual(words(crewFacts({ ...empty, experienceYears: 3 }, "tr")), [
    "Yatta 3+ yıl",
  ]);
  assert.deepEqual(
    words(crewFacts({ ...person, yachtExperienceYears: 0 }, "tr")).filter(
      (label) => label.startsWith("Yatta"),
    ),
    [],
  );
});

test("only somebody who can start now is shown in green", () => {
  const [now] = crewFacts({ ...person, availabilityStatus: "Available" }, "en");
  assert.deepEqual(now, { label: "Available", tone: "success" });
  assert.equal(crewFacts(person, "en")[0].tone, "warning");
});

test("a job is told in a few words, in both languages", () => {
  const job = publicJobPostFromRow(jobRow({ candidate_type: "team" }));
  assert.ok(words(jobFacts(job, "tr")).includes("Çift veya ekip"));
  assert.ok(words(jobFacts(job, "en")).includes("Couple or team"));
  const any = publicJobPostFromRow(jobRow({ candidate_type: "any" }));
  assert.ok(!words(jobFacts(any, "en")).includes("Couple or team"));
});

test("the size of a yacht is written out", () => {
  const { crewChoiceLabel } = loadModule("app/components/crewProfileTexts.ts");
  const { crewWorkPreferences } = loadModule("app/lib/crewProfile.ts");
  const sizes = crewWorkPreferences.filter((wish) => /\d/.test(wish));
  assert.deepEqual(
    sizes.map((size) => crewChoiceLabel(size, "en")),
    ["8–20 m", "20–40 m", "40–60 m", "Over 60 m"],
  );
  assert.equal(crewChoiceLabel("60m+", "tr"), "60 m üzeri");
  assert.equal(crewChoiceLabel("Rotational", "tr"), "Rotasyonlu");
});
