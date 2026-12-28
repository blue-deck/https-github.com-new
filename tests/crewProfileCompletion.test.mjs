import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";

const {
  calculateCrewProfileCompletion,
  describeProfileCompletion,
  isPremiumCrewProfile,
} = loadModule("app/lib/crewProfileCompletion.ts");

const profile = {
  profile_photo_url: "me/portrait.jpg",
  full_name: "Mert Işık",
  current_position: "Deckhand",
  phone: "+90 532 111 22 33",
  email: "mert@example.invalid",
  location: "Bodrum",
  nationality: "Turkey",
  date_of_birth: "1996-02-29",
  gender: "Male",
  height_cm: 178,
  weight_kg: 74,
  smoker: "No",
  visible_tattoos: "Yes",
  bio: "x".repeat(200),
  languages: [
    { name: "Turkish", level: "Native" },
    { name: "English", level: "Fluent" },
  ],
  personal_skills: ["Navigation", "COLREG", "Watchkeeping"],
  personal_characteristics: ["Reliable", "Organized", "Motivated"],
  seeking_positions: ["Bosun", "Captain"],
  work_preferences: ["Private yacht", "Motor yacht"],
  notes: `__BLUDECK_FIND_CREW__${JSON.stringify({ employmentTypes: ["Seasonal"] })}`,
};
const yacht = {
  yacht_name: "S/Y Rüzgâr",
  position: "Deckhand",
  start_date: "2022-04-01",
  location: "Göcek",
  yacht_type: "Sailing yacht",
  yacht_program: "Charter",
  yacht_size: "32 m",
  description: "x".repeat(160),
};
const hotel = {
  yacht_name: "Otel Deniz",
  yacht_type: "__BLUDECK_OTHER_WORK__",
  position: "Waiter",
  start_date: "2018-01-01",
  location: "Fethiye",
  description: "x".repeat(160),
};
const describe = (change = {}, experiences = [yacht, hotel]) =>
  describeProfileCompletion({
    profile: { ...profile, ...change },
    experiences,
  });

test("a profile with something in every part of it is complete", () => {
  // Whoever still works somewhere is not missing an end, and work ashore
  // counts like work on a yacht.
  assert.deepEqual(describe(), { percent: 100, complete: true, missing: [] });
  // More than enough changes nothing.
  const more = describe({}, [hotel, hotel, yacht, { yacht_name: "New" }]);
  assert.equal(more.percent, 100);
});

test("an empty profile learns what helps the most", () => {
  const { percent, complete, missing } = describeProfileCompletion({
    profile: { full_name: "Mert Işık", email: "mert@example.invalid" },
    experiences: [],
  });
  assert.equal(percent, 9);
  assert.equal(complete, false);
  assert.deepEqual(missing, [
    "experience",
    "basics",
    "about",
    "personal",
    "photo",
    "skills",
    "languages",
    "wishes",
  ]);
});

test("each part counts for itself", () => {
  const without = (change, experiences) => {
    const { percent, missing } = describe(change, experiences);
    return [100 - percent, ...missing];
  };
  assert.deepEqual(without({ profile_photo_url: null }), [8, "photo"]);
  assert.deepEqual(without({ phone: "", location: " " }), [8, "basics"]);
  assert.deepEqual(without({ gender: "", height_cm: null }), [4, "personal"]);
  assert.deepEqual(without({ bio: "x".repeat(100) }), [7, "about"]);
  assert.deepEqual(without({}, [yacht]), [12, "experience"]);
  assert.deepEqual(without({}, [yacht, { ...yacht, description: "" }]), [
    6,
    "experience",
  ]);
  assert.deepEqual(without({ languages: [{ name: "Turkish", level: "" }] }), [
    6,
    "languages",
  ]);
  assert.deepEqual(without({ personal_skills: [] }), [4, "skills"]);
  assert.deepEqual(without({ work_preferences: null }), [2, "wishes"]);
  // Marital status is nobody's business unless somebody wants to tell it.
  assert.deepEqual(without({ marital_status: "" }), [0]);
});

test("a profile counts as complete above 85 percent", () => {
  assert.equal(isPremiumCrewProfile(85), false);
  assert.equal(isPremiumCrewProfile(86), true);
  // Something may be missing in a complete profile.
  const { complete, missing } = describe({ personal_skills: [] });
  assert.deepEqual([complete, missing], [true, ["skills"]]);
});

test("an application that was sent long ago is counted the same way", () => {
  // Its yacht stands in front of the description.
  const { yacht_type, yacht_program, yacht_size, location, ...rest } = yacht;
  const details = { yacht_type, yacht_program, yacht_size, location };
  const old = {
    ...rest,
    description: `__BLUDECK_EXPERIENCE_META__${JSON.stringify(details)}\n${yacht.description}`,
  };
  const percentOf = (experience) =>
    calculateCrewProfileCompletion({ profile, experiences: [experience] });
  assert.equal(percentOf(old), percentOf(yacht));
  const unreadable = {
    ...rest,
    description: `__BLUDECK_EXPERIENCE_META__{broken\n${yacht.description}`,
  };
  assert.ok(percentOf(unreadable) < percentOf(yacht));
});

test("values nobody expected count as missing", () => {
  const { percent } = describeProfileCompletion({
    profile: {
      full_name: 5,
      languages: "English",
      personal_skills: [null, 3],
      height_cm: NaN,
      notes: "{",
    },
    experiences: [{}],
  });
  assert.equal(percent, 0);
});
