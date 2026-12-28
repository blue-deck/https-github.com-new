import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.mjs";
import {
  crewAvailabilityStatuses,
  crewDirectoryAvailabilityStatuses,
  crewDiscoveryNotesPrefix,
  defaultCrewDiscoverySettings,
  isCrewVisibleInDirectory,
  parseCrewDiscoverySettings,
} from "../app/lib/crewDiscovery.ts";
import {
  crewExperienceBreakdownFromDateRanges,
  crewExperienceYearsFromDateRanges,
  formatCrewExperienceDuration,
} from "../app/lib/crewExperience.ts";

const {
  crewExperienceMatchesFilters,
  crewExperienceMatchesYachtExperienceOption,
  crewPositionsMatchFilters,
  crewSearchFilterCount,
  crewSearchParamKeys,
  crewSearchParams,
  defaultCrewSearchFilters,
  isCrewExperienceType,
  isValidCrewPositionSearchValues,
  maximumCrewPositionSelections,
  parseCrewSearchFilters,
  parseCrewSearchRequestWithOptions,
} = loadModule("app/lib/crewSearch.ts");
import {
  formatJobMinimumYachtExperience,
  jobMinimumYachtExperiences,
} from "../app/lib/jobPosts.ts";
import { capitalizeInitialInput } from "../app/lib/inputText.ts";

test("crew text inputs capitalize their first typed letter for the site language", async () => {
  const nationalityField = await readFile(
    new URL("../app/components/NationalitySearchField.tsx", import.meta.url),
    "utf8",
  );

  assert.equal(capitalizeInitialInput("captain", "en"), "Captain");
  assert.equal(capitalizeInitialInput("  stewardess", "en"), "  Stewardess");
  assert.equal(capitalizeInitialInput("istanbul", "tr"), "İstanbul");
  assert.equal(capitalizeInitialInput("2nd engineer", "en"), "2nd engineer");
  assert.match(
    nationalityField,
    /setQuery\(capitalizeInitialInput\(event\.target\.value, language\)\)/,
  );
  assert.match(nationalityField, /autoCapitalize="sentences"/);
});

test("find crew excludes Not available from filters while My Profile keeps it", async () => {
  const [searchContract, profile] = await Promise.all([
    readFile(
      new URL("../app/lib/crewSearchRequest.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../app/[lang]/profile/page.tsx", import.meta.url), "utf8"),
  ]);

  assert.deepEqual([...crewAvailabilityStatuses], [
    "Available",
    "In 1 week",
    "In 1 month",
    "Open to offers",
    "Not available",
  ]);
  assert.deepEqual([...crewDirectoryAvailabilityStatuses], [
    "Available",
    "In 1 week",
    "In 1 month",
    "Open to offers",
  ]);
  assert.match(
    searchContract,
    /availabilities: crewDirectoryAvailabilityStatuses/,
  );
  assert.match(profile, /crewAvailabilityStatuses\.map/);
  assert.doesNotMatch(profile, /<option value="">Select availability<\/option>/);
});

test("missing availability defaults to Available and explicit unavailability stays hidden", () => {
  assert.equal(defaultCrewDiscoverySettings.availabilityStatus, "Available");
  assert.equal(parseCrewDiscoverySettings(null).availabilityStatus, "Available");
  assert.equal(parseCrewDiscoverySettings("private notes").availabilityStatus, "Available");
  assert.equal(
    parseCrewDiscoverySettings(`${crewDiscoveryNotesPrefix}{malformed`).availabilityStatus,
    "Available",
  );

  const unavailable = parseCrewDiscoverySettings(
    `${crewDiscoveryNotesPrefix}${JSON.stringify({ availabilityStatus: "Not available" })}`,
  );
  const legacyUnavailable = parseCrewDiscoverySettings(
    `${crewDiscoveryNotesPrefix}${JSON.stringify({ availabilityStatus: "Currently employed" })}`,
  );
  assert.equal(unavailable.availabilityStatus, "Not available");
  assert.equal(legacyUnavailable.availabilityStatus, "Not available");
  assert.equal(isCrewVisibleInDirectory(unavailable), false);
  assert.equal(isCrewVisibleInDirectory(legacyUnavailable), false);
  assert.equal(isCrewVisibleInDirectory(parseCrewDiscoverySettings(null)), true);

  assert.equal(
    parseCrewSearchFilters(
      new URLSearchParams({ availability: "Not available" }),
    ).availability,
    "",
  );
  assert.equal(
    parseCrewSearchFilters(
      new URLSearchParams({ availability: "Available" }),
    ).availability,
    "Available",
  );
});

test("find crew validates nationality against the complete country dataset", async () => {
  const searchContract = await readFile(
    new URL("../app/lib/crewSearchRequest.ts", import.meta.url),
    "utf8",
  );

  assert.match(searchContract, /import \{ nationalityFilterValues \}/);
  assert.match(
    searchContract,
    /nationalities: nationalityFilterValues/,
  );
});

test("round-trips every public crew search criterion through the URL contract", () => {
  const source = new URLSearchParams([
    ["q", "  Chief   Stewardess  "],
    ["position", "Deckhand"],
    ["position", "Chief Stewardess"],
    ["availability", "Available"],
    ["nationality", "Turkish"],
    ["maritalStatus", "Married"],
    ["gender", "Female"],
    ["smoker", "No"],
    ["visibleTattoos", "Yes"],
    ["experienceType", "other"],
    ["experienceMin", "3_5_years"],
    ["premium", "1"],
    ["photo", "1"],
    ["gallery", "1"],
    ["teamCouple", "1"],
  ]);

  const filters = parseCrewSearchFilters(source);
  assert.equal(filters.query, "Chief Stewardess");
  assert.equal(filters.experienceType, "other");
  assert.equal(filters.minimumExperience, "3_5_years");
  assert.deepEqual(filters.positions, ["Chief Steward/ess", "Deckhand"]);
  const canonicalParams = crewSearchParams(filters);
  assert.deepEqual(canonicalParams.getAll("position"), [
    "Chief Steward/ess",
    "Deckhand",
  ]);
  assert.equal(canonicalParams.get("q"), "Chief Stewardess");
  assert.equal(filters.maritalStatus, "Married");
  assert.equal(filters.gender, "Female");
  assert.equal(filters.smoker, "No");
  assert.equal(filters.visibleTattoos, "Yes");
  assert.equal(filters.hasTeamCouple, true);
  assert.equal(crewSearchFilterCount(filters), 15);
});

test("canonicalizes repeated crew positions and matches any exact selected role", () => {
  const fromUrl = parseCrewSearchFilters(
    new URLSearchParams([
      ["position", "Deckhand"],
      ["position", "Captain"],
      ["position", "Deckhand"],
    ]),
  );
  const fromPageProps = parseCrewSearchFilters({
    position: ["Deckhand", "Captain", "Deckhand"],
  });

  assert.deepEqual(fromUrl.positions, ["Captain", "Deckhand"]);
  assert.deepEqual(fromPageProps.positions, fromUrl.positions);
  assert.equal(
    crewSearchParams(fromUrl).toString(),
    "position=Captain&position=Deckhand",
  );
  assert.equal(
    crewSearchParams(fromPageProps).toString(),
    crewSearchParams(fromUrl).toString(),
  );

  assert.equal(crewPositionsMatchFilters(["Captain"], []), true);
  assert.equal(
    crewPositionsMatchFilters(
      ["Chief Stewardess", "Deckhand"],
      ["Captain", "Deckhand"],
    ),
    true,
  );
  assert.equal(
    crewPositionsMatchFilters(
      ["Chief Stewardess", "Relief Captain"],
      ["Captain", "Deckhand"],
    ),
    false,
  );
  assert.equal(
    crewPositionsMatchFilters(["Fleet Captain"], ["Captain"]),
    false,
  );
  assert.equal(
    crewPositionsMatchFilters(["Captain"], ["Captain!"]),
    false,
  );
  assert.equal(
    crewPositionsMatchFilters(["CAPTAIN"], ["Captain"]),
    true,
  );
  // One job, two spellings.
  assert.equal(
    crewPositionsMatchFilters(["Chief Stewardess"], ["Chief Steward/ess"]),
    true,
  );
  assert.equal(
    crewPositionsMatchFilters(["Chief Steward/ess"], ["Chief Stewardess"]),
    true,
  );
});

test("validates the crew position multi-select request boundary", async () => {
  const [requestContract, searchContract, route] = await Promise.all([
    readFile(
      new URL("../app/lib/crewSearchRequest.ts", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../app/lib/crewSearch.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/find-crew/route.ts", import.meta.url), "utf8"),
  ]);
  const allowedPositions = Array.from(
    { length: maximumCrewPositionSelections + 1 },
    (_, index) => `Position ${index + 1}`,
  );
  const twelvePositions = allowedPositions.slice(
    0,
    maximumCrewPositionSelections,
  );
  const requestOptions = {
    positions: allowedPositions,
    availabilities: ["Available"],
    nationalities: ["Turkish"],
    minimumExperiences: ["1_year"],
  };

  assert.equal(isValidCrewPositionSearchValues([], allowedPositions), true);
  assert.equal(
    isValidCrewPositionSearchValues(twelvePositions, allowedPositions),
    true,
  );
  assert.equal(
    isValidCrewPositionSearchValues(
      [...twelvePositions, allowedPositions[12]],
      allowedPositions,
    ),
    false,
  );
  assert.equal(
    isValidCrewPositionSearchValues(["Unknown position"], allowedPositions),
    false,
  );
  assert.equal(
    isValidCrewPositionSearchValues(["position 1"], allowedPositions),
    false,
  );
  assert.equal(
    isValidCrewPositionSearchValues([" Position 1 "], allowedPositions),
    false,
  );
  assert.equal(isValidCrewPositionSearchValues([""], allowedPositions), false);
  assert.equal(
    isValidCrewPositionSearchValues([" ".repeat(121)], allowedPositions),
    false,
  );
  assert.equal(
    isValidCrewPositionSearchValues(["Position 1\u0000"], allowedPositions),
    false,
  );
  assert.equal(
    isValidCrewPositionSearchValues(["Position 1\nMate"], allowedPositions),
    false,
  );

  const validRepeated = parseCrewSearchRequestWithOptions(
    new URLSearchParams([
      ["position", "Position 2"],
      ["position", "Position 1"],
      ["position", "Position 2"],
      ["availability", "Available"],
    ]),
    requestOptions,
  );
  assert.equal(validRepeated.ok, true);
  assert.deepEqual(
    validRepeated.ok ? validRepeated.filters.positions : [],
    ["Position 1", "Position 2"],
  );
  assert.equal(
    parseCrewSearchRequestWithOptions(
      new URLSearchParams(
        twelvePositions.map((position) => ["position", position]),
      ),
      requestOptions,
    ).ok,
    true,
  );
  assert.equal(
    parseCrewSearchRequestWithOptions(
      new URLSearchParams(
        allowedPositions.map((position) => ["position", position]),
      ),
      requestOptions,
    ).ok,
    false,
  );
  assert.equal(
    parseCrewSearchRequestWithOptions(
      new URLSearchParams({ position: "Unknown position" }),
      requestOptions,
    ).ok,
    false,
  );
  assert.equal(
    parseCrewSearchRequestWithOptions(
      new URLSearchParams([
        ["q", "Captain"],
        ["q", "Deckhand"],
      ]),
      requestOptions,
    ).ok,
    false,
  );
  const validCursor = `v2.${"a".repeat(16)}.b.${"c".repeat(22)}`;
  assert.equal(
    parseCrewSearchRequestWithOptions(
      new URLSearchParams({ cursor: validCursor }),
      requestOptions,
    ).ok,
    true,
  );
  assert.equal(
    parseCrewSearchRequestWithOptions(
      new URLSearchParams({ cursor: "v2.invalid" }),
      requestOptions,
    ).ok,
    false,
  );
  assert.match(
    requestContract,
    /positions: publicJobSearchTaxonomy\.positions/,
  );
  assert.match(
    searchContract,
    /key === "position"[\s\S]*?valueCount > maximumCrewPositionSelections/,
  );
  assert.match(
    requestContract,
    /return parseCrewSearchRequestWithOptions\(searchParams, \{/,
  );
  assert.match(
    searchContract,
    /key === "position"[\s\S]*?: valueCount !== 1/,
  );
  assert.match(
    route,
    /import \{ parseCrewSearchRequest \} from "\.\.\/\.\.\/lib\/crewSearchRequest";/,
  );
  assert.match(route, /const parsed = parseCrewSearchRequest\(searchParams\)/);
});

test("accepts only supported experience types and omits Any from canonical URLs", () => {
  assert.equal(crewSearchParamKeys.has("experienceType"), true);
  assert.equal(isCrewExperienceType("any"), true);
  assert.equal(isCrewExperienceType("yacht"), true);
  assert.equal(isCrewExperienceType("other"), true);
  assert.equal(isCrewExperienceType("combined"), false);

  const anyFilters = parseCrewSearchFilters(
    new URLSearchParams({ experienceType: "any" }),
  );
  const yachtFilters = parseCrewSearchFilters(
    new URLSearchParams({ experienceType: "yacht" }),
  );
  const invalidFilters = parseCrewSearchFilters(
    new URLSearchParams({ experienceType: "combined" }),
  );

  assert.equal(anyFilters.experienceType, "any");
  assert.equal(crewSearchParams(anyFilters).toString(), "");
  assert.equal(yachtFilters.experienceType, "yacht");
  assert.equal(crewSearchParams(yachtFilters).toString(), "experienceType=yacht");
  assert.equal(invalidFilters.experienceType, "any");
  assert.equal(crewSearchParams(invalidFilters).toString(), "");
});

test("find crew API rejects unsupported experience type values", async () => {
  const searchContract = await readFile(
    new URL("../app/lib/crewSearch.ts", import.meta.url),
    "utf8",
  );

  assert.match(
    searchContract,
    /experienceType = searchParams\.get\("experienceType"\)[\s\S]*?!isCrewExperienceType\(experienceType\)/,
  );
});

test("filters Team/Couple crew as separate profiles from accepted connections", async () => {
  const [searchContract, dataSource] = await Promise.all([
    readFile(new URL("../app/lib/crewSearch.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/findCrewData.ts", import.meta.url), "utf8"),
  ]);

  const accepted = parseCrewSearchFilters(
    new URLSearchParams({ teamCouple: "1" }),
  );
  const rejected = parseCrewSearchFilters(
    new URLSearchParams({ teamCouple: "true" }),
  );

  assert.equal(crewSearchParamKeys.has("teamCouple"), true);
  assert.equal(accepted.hasTeamCouple, true);
  assert.equal(crewSearchParams(accepted).toString(), "teamCouple=1");
  assert.equal(rejected.hasTeamCouple, false);
  assert.match(
    searchContract,
    /const crewBooleanSearchParamKeys = \[\s*"premium",\s*"photo",\s*"gallery",\s*"teamCouple",\s*\]/,
  );
  assert.match(dataSource, /\.from\("crew_team_relationships"\)/);
  assert.match(dataSource, /\.eq\("status", "accepted"\)/);
  assert.match(
    dataSource,
    /if \(filters\.hasTeamCouple && !record\.hasTeamCouple\) return false;/,
  );
  assert.match(
    dataSource,
    /profiles: selected\.map\(\(record\) => record\.preview\)/,
  );
});

test("removes location from the crew filter contract", async () => {
  const filters = parseCrewSearchFilters(
    new URLSearchParams({ location: "Athens" }),
  );
  const dataSource = await readFile(
    new URL("../app/lib/findCrewData.ts", import.meta.url),
    "utf8",
  );

  assert.equal(crewSearchParamKeys.has("location"), false);
  assert.equal(Object.hasOwn(filters, "location"), false);
  assert.equal(crewSearchParams(filters).toString(), "");
  assert.doesNotMatch(dataSource, /filters\.location/);
  assert.doesNotMatch(dataSource, /locations: sortedCrewFacet/);
});

test("removes language from the crew filter contract", async () => {
  const filters = parseCrewSearchFilters(
    new URLSearchParams({ language: "English" }),
  );
  const dataSource = await readFile(
    new URL("../app/lib/findCrewData.ts", import.meta.url),
    "utf8",
  );

  assert.equal(crewSearchParamKeys.has("language"), false);
  assert.equal(Object.hasOwn(filters, "language"), false);
  assert.equal(crewSearchParams(filters).toString(), "");
  assert.doesNotMatch(dataSource, /filters\.language/);
  assert.doesNotMatch(dataSource, /languages: sortedCrewFacet/);
});

test("removes employment type from the crew filter contract", async () => {
  const filters = parseCrewSearchFilters(
    new URLSearchParams({ contract: "Permanent" }),
  );

  assert.equal(crewSearchParamKeys.has("contract"), false);
  assert.equal(Object.hasOwn(filters, "employmentType"), false);
  assert.equal(crewSearchParams(filters).toString(), "");
});

test("removes skills, professional trait, and work preference filters", async () => {
  const filters = parseCrewSearchFilters(
    new URLSearchParams({
      skill: "Silver service",
      characteristic: "Team player",
      preference: "Motor yacht",
    }),
  );

  for (const key of ["skill", "characteristic", "preference"]) {
    assert.equal(crewSearchParamKeys.has(key), false);
  }
  for (const key of ["skill", "characteristic", "workPreference"]) {
    assert.equal(Object.hasOwn(filters, key), false);
  }
  assert.equal(crewSearchParams(filters).toString(), "");
});

test("accepts only the personal filter options offered by My Profile", () => {
  const accepted = parseCrewSearchFilters(
    new URLSearchParams({
      gender: "Male",
      smoker: "Yes",
      visibleTattoos: "No",
    }),
  );
  assert.equal(accepted.gender, "Male");
  assert.equal(accepted.smoker, "Yes");
  assert.equal(accepted.visibleTattoos, "No");

  const rejected = parseCrewSearchFilters(
    new URLSearchParams({
      gender: "male",
      smoker: "Sometimes",
      visibleTattoos: "Prefer not to say",
    }),
  );
  assert.equal(rejected.gender, "");
  assert.equal(rejected.smoker, "");
  assert.equal(rejected.visibleTattoos, "");
});

test("keeps personal filters server-side while matching crew records", async () => {
  const dataSource = await readFile(
    new URL("../app/lib/findCrewData.ts", import.meta.url),
    "utf8",
  );

  assert.match(dataSource, /sameCrewValue\(record\.gender, filters\.gender\)/);
  assert.match(dataSource, /sameCrewValue\(record\.smoker, filters\.smoker\)/);
  assert.match(
    dataSource,
    /sameCrewValue\(record\.visibleTattoos, filters\.visibleTattoos\)/,
  );
  assert.doesNotMatch(
    dataSource.match(/export type DiscoverableCrewPreview = \{[\s\S]*?\n\};/)?.[0] || "",
    /\b(?:gender|smoker|visibleTattoos):/,
  );
});

test("removes joined date from the crew filter contract", () => {
  const filters = parseCrewSearchFilters(
    new URLSearchParams({ memberSince: "2024-05" }),
  );

  assert.equal(crewSearchParamKeys.has("memberSince"), false);
  assert.equal(Object.hasOwn(filters, "memberSince"), false);
  assert.equal(crewSearchParams(filters).toString(), "");
});

test("removes minimum language level from the crew filter contract", () => {
  const filters = parseCrewSearchFilters(
    new URLSearchParams({ level: "Advanced" }),
  );

  assert.equal(crewSearchParamKeys.has("level"), false);
  assert.equal(Object.hasOwn(filters, "languageLevel"), false);
  assert.equal(crewSearchParams(filters).toString(), "");
});

test("removes public references and documents from the crew filter contract", () => {
  const filters = parseCrewSearchFilters(
    new URLSearchParams({ references: "1", documents: "1" }),
  );

  assert.equal(crewSearchParamKeys.has("references"), false);
  assert.equal(crewSearchParamKeys.has("documents"), false);
  assert.equal(Object.hasOwn(filters, "hasReferences"), false);
  assert.equal(Object.hasOwn(filters, "hasDocuments"), false);
  assert.equal(crewSearchParams(filters).toString(), "");
});

test("rejects unsupported minimum yacht experience options", () => {
  const filters = parseCrewSearchFilters(
    new URLSearchParams({
      experienceMin: "8",
      premium: "true",
    }),
  );

  assert.equal(filters.minimumExperience, null);
  assert.equal(filters.premiumOnly, false);
  assert.equal(crewSearchParams(filters).toString(), "");
});

test("a job post can ask for every kind of experience that can be searched", async () => {
  const [editor, searchContract, dataSource] = await Promise.all([
    readFile(
      new URL("../app/[lang]/hiring/jobs/JobPostEditor.tsx", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../app/lib/crewSearchRequest.ts", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../app/lib/findCrewData.ts", import.meta.url),
      "utf8",
    ),
  ]);

  assert.deepEqual([...jobMinimumYachtExperiences], [
    "0_6_months",
    "1_year",
    "2_years",
    "3_years",
    "1_3_years",
    "3_5_years",
    "5_plus_years",
    "5_10_years",
    "10_plus_years",
    "15_plus_years",
    "20_plus_years",
  ]);
  assert.deepEqual(
    jobMinimumYachtExperiences.map((option) =>
      formatJobMinimumYachtExperience(option, "en"),
    ),
    [
      "0–6 months",
      "1+ years",
      "2+ years",
      "3+ years",
      "1–3 years",
      "3–5 years",
      "5+ years",
      "5–10 years",
      "10+ years",
      "15+ years",
      "20+ years",
    ],
  );
  assert.match(editor, /jobMinimumYachtExperiences\.map/);
  assert.match(
    searchContract,
    /minimumExperiences: jobMinimumYachtExperiences/,
  );
  assert.match(
    dataSource,
    /crewExperienceMatchesFilters\(preview, filters\)/,
  );
});

test("matches crew yacht experience against ranged and plus options", () => {
  assert.equal(crewExperienceMatchesYachtExperienceOption(0, "0_6_months"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(0.5, "0_6_months"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(0.6, "0_6_months"), false);
  assert.equal(crewExperienceMatchesYachtExperienceOption(1, "1_year"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(20, "1_year"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(2.5, "2_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(1.9, "2_years"), false);
  assert.equal(crewExperienceMatchesYachtExperienceOption(13.1, "2_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(3, "3_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(2.9, "3_years"), false);
  assert.equal(crewExperienceMatchesYachtExperienceOption(13.1, "3_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(2.9, "1_3_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(3.1, "1_3_years"), false);
  assert.equal(crewExperienceMatchesYachtExperienceOption(4.7, "3_5_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(5.1, "3_5_years"), false);
  assert.equal(crewExperienceMatchesYachtExperienceOption(12, "5_plus_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(8, "5_10_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(11, "5_10_years"), false);
  assert.equal(crewExperienceMatchesYachtExperienceOption(10, "10_plus_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(14.9, "15_plus_years"), false);
  assert.equal(crewExperienceMatchesYachtExperienceOption(20, "20_plus_years"), true);
  assert.equal(crewExperienceMatchesYachtExperienceOption(3, null), true);
});

test("matches minimum experience against the selected type without summing categories", () => {
  const mixedExperience = {
    yachtExperienceYears: 1,
    otherExperienceYears: 5,
  };

  assert.equal(
    crewExperienceMatchesFilters(mixedExperience, {
      ...defaultCrewSearchFilters,
      experienceType: "any",
      minimumExperience: "5_plus_years",
    }),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(mixedExperience, {
      ...defaultCrewSearchFilters,
      experienceType: "yacht",
      minimumExperience: "5_plus_years",
    }),
    false,
  );
  assert.equal(
    crewExperienceMatchesFilters(mixedExperience, {
      ...defaultCrewSearchFilters,
      experienceType: "other",
      minimumExperience: "5_plus_years",
    }),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: 1.5, otherExperienceYears: 1.5 },
      {
        ...defaultCrewSearchFilters,
        experienceType: "any",
        minimumExperience: "3_years",
      },
    ),
    false,
  );
});

test("typed experience without a range requires dated experience", () => {
  const emptyExperience = {
    yachtExperienceYears: 0,
    otherExperienceYears: 0,
  };

  assert.equal(
    crewExperienceMatchesFilters(emptyExperience, defaultCrewSearchFilters),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(emptyExperience, {
      ...defaultCrewSearchFilters,
      experienceType: "yacht",
    }),
    false,
  );
  assert.equal(
    crewExperienceMatchesFilters(emptyExperience, {
      ...defaultCrewSearchFilters,
      experienceType: "other",
    }),
    false,
  );
  assert.equal(
    crewExperienceMatchesFilters(emptyExperience, {
      ...defaultCrewSearchFilters,
      minimumExperience: "0_6_months",
    }),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(emptyExperience, {
      ...defaultCrewSearchFilters,
      experienceType: "yacht",
      minimumExperience: "0_6_months",
    }),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(emptyExperience, {
      ...defaultCrewSearchFilters,
      minimumExperience: 0,
    }),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(emptyExperience, {
      ...defaultCrewSearchFilters,
      experienceType: "yacht",
      minimumExperience: 0,
    }),
    false,
  );
});

test("matches the Find Crew 0–6 month option as an inclusive range", () => {
  const filters = {
    ...defaultCrewSearchFilters,
    experienceType: "yacht",
    minimumExperience: "0_6_months",
  };

  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: 0, otherExperienceYears: 0 },
      filters,
    ),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: 0.4999, otherExperienceYears: 4 },
      filters,
    ),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: 0.5, otherExperienceYears: 0 },
      filters,
    ),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: 0.5001, otherExperienceYears: 0 },
      filters,
    ),
    false,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: 0.75, otherExperienceYears: 0 },
      filters,
    ),
    false,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: Number.NaN, otherExperienceYears: 0 },
      filters,
    ),
    false,
  );
});

test("Any 0–6 month experience does not let an empty category hide longer experience", () => {
  const filters = {
    ...defaultCrewSearchFilters,
    experienceType: "any",
    minimumExperience: "0_6_months",
  };

  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: 0.4, otherExperienceYears: 0.5 },
      filters,
    ),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: 5, otherExperienceYears: 0 },
      filters,
    ),
    false,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      { yachtExperienceYears: 0, otherExperienceYears: 2 },
      filters,
    ),
    false,
  );
});

test("applies the 0–6 month range to exact dated experience boundaries", () => {
  const currentDate = new Date("2025-01-15T12:00:00.000Z");
  const throughJune = crewExperienceBreakdownFromDateRanges(
    [
      {
        yacht_type: "Motor Yacht",
        start_date: "2024-01-01",
        end_date: "2024-06-30",
      },
    ],
    currentDate,
  );
  const throughJulyFirst = crewExperienceBreakdownFromDateRanges(
    [
      {
        yacht_type: "Motor Yacht",
        start_date: "2024-01-01",
        end_date: "2024-07-01",
      },
    ],
    currentDate,
  );
  const filters = {
    ...defaultCrewSearchFilters,
    experienceType: "yacht",
    minimumExperience: "0_6_months",
  };

  assert.equal(throughJune.yachtYears, 0.4986);
  assert.equal(throughJulyFirst.yachtYears, 0.5013);
  assert.equal(
    crewExperienceMatchesFilters(
      {
        yachtExperienceYears: throughJune.yachtYears,
        otherExperienceYears: throughJune.otherYears,
      },
      filters,
    ),
    true,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      {
        yachtExperienceYears: throughJulyFirst.yachtYears,
        otherExperienceYears: throughJulyFirst.otherYears,
      },
      filters,
    ),
    false,
  );
});

test("round-trips the Find Crew 0–6 month option through its public URL", () => {
  const filters = parseCrewSearchFilters(
    new URLSearchParams({ experienceMin: "0_6_months" }),
  );

  assert.equal(filters.minimumExperience, "0_6_months");
  assert.equal(
    crewSearchParams(filters).toString(),
    "experienceMin=0_6_months",
  );
});

test("accepts only the supported marital status filters", () => {
  assert.equal(
    parseCrewSearchFilters(
      new URLSearchParams({ maritalStatus: "Single" }),
    ).maritalStatus,
    "Single",
  );
  assert.equal(
    parseCrewSearchFilters(
      new URLSearchParams({ maritalStatus: "Separated" }),
    ).maritalStatus,
    "",
  );
  assert.equal(
    parseCrewSearchFilters(
      new URLSearchParams({ maritalStatus: "single" }),
    ).maritalStatus,
    "",
  );
});

test("merges exact yacht-work days without overstating short or overlapping roles", () => {
  const currentDate = new Date("2025-01-15T12:00:00.000Z");
  assert.equal(
    crewExperienceYearsFromDateRanges(
      [
        {
          yacht_type: "Motor Yacht",
          start_date: "2024-01-01",
          end_date: "2024-06-30",
        },
        {
          yacht_type: "Sailing Yacht",
          start_date: "2024-04-01",
          end_date: "2024-12-31",
        },
        {
          yacht_type: "__BLUDECK_OTHER_WORK__",
          start_date: "2010-01-01",
          end_date: "2020-12-31",
        },
      ],
      currentDate,
    ),
    1,
  );
  assert.equal(
    crewExperienceYearsFromDateRanges(
      [
        {
          yacht_type: "Motor Yacht",
          start_date: "2024-01-31",
          end_date: "2024-02-01",
        },
      ],
      currentDate,
    ),
    0.1,
  );
});

test("calculates overlap-safe yacht and other work durations independently", () => {
  const breakdown = crewExperienceBreakdownFromDateRanges(
    [
      {
        yacht_type: "Motor Yacht",
        start_date: "2024-01-01",
        end_date: "2024-06-30",
      },
      {
        yacht_type: "Sailing Yacht",
        start_date: "2024-04-01",
        end_date: "2024-12-31",
      },
      {
        yacht_type: "__BLUDECK_OTHER_WORK__",
        start_date: "2024-01-01",
        end_date: "2024-03-31",
      },
      {
        yacht_type: "__BLUDECK_OTHER_WORK__",
        start_date: "2024-03-01",
        end_date: "2024-06-30",
      },
    ],
    new Date("2025-01-15T12:00:00.000Z"),
  );

  assert.equal(Math.round(breakdown.yachtYears * 10) / 10, 1);
  assert.equal(Math.round(breakdown.otherYears * 10) / 10, 0.5);
});

test("uses exact duration at minimum-experience boundaries", () => {
  const justUnderOneYear = [
    {
      yacht_type: "Motor Yacht",
      start_date: "2024-01-01",
      end_date: "2024-12-29",
    },
  ];
  const exactlyOneYear = [
    {
      yacht_type: "Motor Yacht",
      start_date: "2023-01-01",
      end_date: "2023-12-31",
    },
  ];
  const underOneYearBreakdown = crewExperienceBreakdownFromDateRanges(
    justUnderOneYear,
    new Date("2025-01-15T12:00:00.000Z"),
  );
  const oneYearBreakdown = crewExperienceBreakdownFromDateRanges(
    exactlyOneYear,
    new Date("2025-01-15T12:00:00.000Z"),
  );

  assert.equal(underOneYearBreakdown.yachtYears, 0.9972);
  assert.equal(oneYearBreakdown.yachtYears, 1);
  assert.equal(
    crewExperienceYearsFromDateRanges(
      justUnderOneYear,
      new Date("2025-01-15T12:00:00.000Z"),
    ),
    1,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      {
        yachtExperienceYears: underOneYearBreakdown.yachtYears,
        otherExperienceYears: underOneYearBreakdown.otherYears,
      },
      {
        ...defaultCrewSearchFilters,
        experienceType: "yacht",
        minimumExperience: "1_year",
      },
    ),
    false,
  );
  assert.equal(
    crewExperienceMatchesFilters(
      {
        yachtExperienceYears: oneYearBreakdown.yachtYears,
        otherExperienceYears: oneYearBreakdown.otherYears,
      },
      {
        ...defaultCrewSearchFilters,
        experienceType: "yacht",
        minimumExperience: "1_year",
      },
    ),
    true,
  );
  assert.equal(
    formatCrewExperienceDuration(oneYearBreakdown.yachtYears, "en"),
    "1+ years",
  );
});

test("formats experience without decimal-year labels", () => {
  assert.equal(formatCrewExperienceDuration(0, "en"), "0");
  assert.equal(formatCrewExperienceDuration(0.499, "en"), "0–6 months");
  assert.equal(formatCrewExperienceDuration(0.5, "en"), "0–6 months");
  assert.equal(formatCrewExperienceDuration(0.501, "en"), "6–12 months");
  assert.equal(formatCrewExperienceDuration(0.999, "en"), "6–12 months");
  assert.equal(formatCrewExperienceDuration(1, "en"), "1+ years");
  assert.equal(formatCrewExperienceDuration(1.2, "en"), "1+ years");
  assert.equal(formatCrewExperienceDuration(13.1, "en"), "13+ years");
  assert.equal(formatCrewExperienceDuration(0.4, "tr"), "0–6 ay");
  assert.equal(formatCrewExperienceDuration(13.1, "tr"), "13+ yıl");
});

test("ignores future, reversed, and malformed yacht experience dates", () => {
  assert.equal(
    crewExperienceYearsFromDateRanges(
      [
        { start_date: "2025-01-20", end_date: "" },
        { start_date: "2024-05-02", end_date: "2024-05-01" },
        { start_date: "not-a-date", end_date: "" },
      ],
      new Date("2025-01-15T12:00:00.000Z"),
    ),
    0,
  );
});
