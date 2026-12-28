import assert from "node:assert/strict";
import test from "node:test";
import { kaan, work } from "./helpers/crewProfiles.mjs";
import { loadModule } from "./helpers/loadModule.mjs";

const {
  checkCertificate,
  checkCrewExperience,
  checkCrewProfile,
  checkReference,
} = loadModule("app/lib/crewProfileRequest.ts");
const {
  crewLanguageOptions,
  crewProfileLimits: limits,
  crewWorkPreferences,
} = loadModule("app/lib/crewProfile.ts");
const { jobSkillOptions } = loadModule("app/lib/jobPosts.ts");

/** What is stored of one field, or undefined when it has to be corrected. */
function stored(field, value) {
  const { values, problems } = checkCrewProfile({ [field]: value });
  assert.deepEqual(problems, field in values ? [] : [field]);
  return values[field];
}
const allRefused = (field, values) => {
  for (const value of values) {
    assert.equal(stored(field, value), undefined, `${field}: ${value}`);
  }
};
const day = (days) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test("only what is sent is changed, and nothing unknown gets through", () => {
  assert.deepEqual(checkCrewProfile({}), { values: {}, problems: [] });
  assert.deepEqual(checkCrewProfile({ location: " Göcek ", smoker: "" }), {
    values: { location: "Göcek", smoker: "" },
    problems: [],
  });
  const { values, problems } = checkCrewProfile({
    user_id: "somebody",
    constructor: "x",
    about: "Hello",
    weightKg: 20,
  });
  assert.deepEqual(values, { about: "Hello" });
  assert.deepEqual(problems, ["user_id", "constructor", "weightKg"]);
});

test("a name and a position are always there, everything else may stay open", () => {
  allRefused("name", ["", "A", " \n ", "x".repeat(121), null, 5]);
  assert.equal(stored("name", " Mert\n  Işık "), "Mert Işık");
  allRefused("position", ["", null, "x".repeat(121)]);
  assert.equal(stored("position", "Chief Stewardess"), "Chief Steward/ess");
  // A position nobody thought of is one as well.
  assert.equal(stored("position", "Drone Pilot"), "Drone Pilot");
  for (const field of [
    "location",
    "nationality",
    "dateOfBirth",
    "gender",
    "maritalStatus",
    "smoker",
    "visibleTattoos",
    "phone",
    "about",
  ]) {
    assert.equal(stored(field, ""), "", field);
  }
  assert.equal(stored("heightCm", null), null);
  assert.equal(stored("weightKg", null), null);
});

test("a country is kept as the country, however it is written", () => {
  for (const value of ["TR", "Turkey", "Turkish", " turkish "]) {
    assert.equal(stored("nationality", value), "Turkey", value);
  }
  allRefused("nationality", ["Atlantis", "T", null, 90]);
});

test("details about a person are possible ones", () => {
  assert.equal(stored("dateOfBirth", "1996-02-29"), "1996-02-29");
  allRefused("dateOfBirth", [
    "1995-02-29",
    "1896-01-01",
    "29/02/1996",
    "1996-2-9",
    day(3),
    null,
  ]);
  assert.equal(stored("heightCm", 172), 172);
  allRefused("heightCm", [99, 251, 172.5, "172", NaN, ""]);
  assert.equal(stored("weightKg", 63), 63);
  allRefused("weightKg", [29, 301, "63"]);
  assert.equal(stored("gender", "Female"), "Female");
  allRefused("gender", ["female", "Captain", null]);
  assert.equal(stored("maritalStatus", "Married"), "Married");
  allRefused("maritalStatus", ["In a relationship"]);
  allRefused("smoker", ["yes", true]);
});

test("a phone number works from every country", () => {
  assert.equal(stored("phone", " +90 532 111 22 33 "), "+90 532 111 22 33");
  assert.equal(stored("phone", "0090 (532) 111-22-33"), "+90 (532) 111-22-33");
  allRefused("phone", [
    "0532 111 22 33",
    "+90 12",
    "+90 532 111 22 33 44 55 66",
    "+90 call me",
    "javascript:alert(1)",
    null,
  ]);
  assert.equal(stored("email", " ada@example.com "), "ada@example.com");
  allRefused("email", ["", "ada", "ada@example", "ada @example.com", null]);
});

test("a text keeps its paragraphs and nothing nobody can see", () => {
  assert.equal(
    stored("about", " One.\r\n\r\n\r\n\r\nTwo.\u0000\tThree. "),
    "One.\n\nTwo.  Three.",
  );
  assert.equal(stored("about", "x".repeat(limits.about)).length, limits.about);
  allRefused("about", ["x".repeat(limits.about + 1), null]);
});

test("choices are known ones, none of them twice and not too many", () => {
  const skills = jobSkillOptions.slice(0, limits.skills);
  assert.deepEqual(stored("skills", skills), skills);
  assert.deepEqual(stored("skills", [skills[0], skills[0]]), [skills[0]]);
  allRefused("skills", [
    jobSkillOptions.slice(0, limits.skills + 1),
    ["Cooking with fire"],
    "Navigation",
    null,
  ]);
  assert.deepEqual(stored("workPreferences", [...crewWorkPreferences]), [
    ...crewWorkPreferences,
  ]);
  allRefused("employmentTypes", [["permanent"]]);
  allRefused("preferredRegions", [["The moon"]]);
  assert.deepEqual(
    stored("seekingPositions", ["Chief Stewardess", "Chief Steward/ess"]),
    ["Chief Steward/ess"],
  );
  assert.equal(stored("availability", "In 1 week"), "In 1 week");
  allRefused("availability", ["", "Currently employed", null]);
});

test("a language comes with how well somebody speaks it", () => {
  const spoken = (name, level) => ({ name, level });
  assert.deepEqual(
    stored("languages", [
      { ...spoken("English", "Fluent"), more: "x" },
      spoken("English", "Basic"),
      // One that is not on the list was typed before there was a list.
      spoken("Laz", "Native"),
    ]),
    [spoken("English", "Fluent"), spoken("Laz", "Native")],
  );
  allRefused("languages", [
    [spoken("English", "")],
    [spoken("", "Fluent")],
    [spoken("English", "Perfect")],
    ["English"],
    [null],
    crewLanguageOptions
      .slice(0, limits.languages + 1)
      .map((name) => spoken(name, "Basic")),
  ]);
});

/** An experience as the window sends it. */
function entry(change) {
  const { id, photo, ...rest } = work(change);
  assert.ok(id && photo !== undefined);
  return rest;
}
const problemsOf = (change) => checkCrewExperience(entry(change)).problems;

test("an experience is stored as it was entered", () => {
  const given = entry({ references: [kaan] });
  assert.deepEqual(checkCrewExperience(given), { values: given, problems: [] });
  // Whoever is still there has no end.
  assert.deepEqual(problemsOf({ endDate: "" }), []);
  assert.deepEqual(
    problemsOf({ elsewhere: true, yachtType: "", yachtSize: "", duties: "" }),
    [],
  );
});

test("an experience is always sent as a whole", () => {
  assert.deepEqual(checkCrewExperience({}).problems, [
    "elsewhere",
    "name",
    "position",
    "startDate",
    "endDate",
    "yachtType",
    "yachtProgram",
    "yachtSize",
    "location",
    "duties",
    "referencesOnRequest",
    "references",
  ]);
  const more = { ...entry(), user_id: "somebody" };
  assert.deepEqual(checkCrewExperience(more).problems, ["user_id"]);
});

test("work has begun, and it ends after it began", () => {
  for (const [change, expected] of [
    [{ startDate: "" }, ["startDate"]],
    [{ startDate: null, endDate: null }, ["startDate", "endDate"]],
    [{ startDate: day(40), endDate: "" }, ["startDate"]],
    [{ startDate: "2022-04-01", endDate: "2022-03-31" }, ["endDate"]],
    [{ startDate: "2022-04-01", endDate: "2022-04-01" }, []],
    // Whoever begins this month can say so before the day has come.
    [{ startDate: `${day(0).slice(0, 7)}-28`, endDate: "" }, []],
  ]) {
    assert.deepEqual(problemsOf(change), expected, JSON.stringify(change));
  }
});

test("the length of a yacht is a number with its unit", () => {
  for (const yachtSize of ["", "8 m", "45.5 m", "150 ft"]) {
    assert.deepEqual(problemsOf({ yachtSize }), [], yachtSize);
  }
  for (const yachtSize of ["45", "0 m", "45,5 m", "1000 m", "45 miles", null]) {
    assert.deepEqual(problemsOf({ yachtSize }), ["yachtSize"], yachtSize);
  }
});

test("somebody who can tell about the work has a name", () => {
  assert.deepEqual(checkReference(kaan), { values: kaan, problems: [] });
  const only = { name: "Jo", role: "", phone: "", email: "" };
  assert.deepEqual(checkReference(only).problems, []);
  assert.deepEqual(
    checkReference({ ...only, name: " ", phone: "12", email: "jo@" }).problems,
    ["name", "phone", "email"],
  );
  assert.deepEqual(problemsOf({ references: Array(5).fill(kaan) }), []);
  for (const references of [
    Array(6).fill(kaan),
    [{ ...kaan, name: "" }],
    [null],
    "Kaan",
  ]) {
    assert.deepEqual(problemsOf({ references }), ["references"]);
  }
});

test("a paper has a name; its date may be missing", () => {
  const passport = {
    name: "Passport",
    validUntil: "2031-05-01",
    neverExpires: false,
    onCv: true,
  };
  assert.deepEqual(checkCertificate(passport), {
    values: passport,
    problems: [],
  });
  assert.deepEqual(
    checkCertificate({ ...passport, validUntil: "" }).problems,
    [],
  );
  assert.deepEqual(
    checkCertificate({
      name: "",
      validUntil: "soon",
      neverExpires: "no",
      onCv: 1,
      file: "x",
    }).problems,
    ["name", "validUntil", "neverExpires", "onCv", "file"],
  );
});
