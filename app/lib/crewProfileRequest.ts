import { isCalendarDay } from "./checklists";
import {
  countryOptionFromNationalityValue,
  nationalityStorageValue,
} from "./countries";
import {
  crewEmploymentTypes,
  crewPreferredLocations,
  isCrewAvailabilityStatus,
} from "./crewDiscovery";
import {
  crewLanguageLevels,
  crewProfileLimits as limits,
  crewWorkPreferences,
  crewYachtPrograms,
  crewYachtTypes,
  type CrewCertificateEntry,
  type CrewExperienceEntry,
  type CrewLanguage,
  type CrewProfileChanges,
  type ExperienceReference,
} from "./crewProfile";
import {
  crewGenderOptions,
  crewMaritalStatuses,
  crewYesNoOptions,
} from "./crewSearch";
import { isEmailAddress } from "./emailAddress";
import { jobCharacteristicOptions, jobSkillOptions } from "./jobPosts";
import { canonicalPosition } from "./yachtOperations";

// The rules for everything crew members write about themselves. The windows of
// the profile page use them to mark what has to be corrected, and the server
// uses the same ones for whatever reaches it.

/** Gives the value back as it is stored, or undefined when it is not one. */
type Rule<Value> = (value: unknown) => Value | undefined;
type Rules<Values> = { [Field in keyof Values]-?: Rule<Values[Field]> };

export type Checked<Values> = {
  /** What can be stored. */
  values: Partial<Values>;
  /** The fields with something to correct, in the order they were given. */
  problems: Array<keyof Values & string>;
};

const profileRules: Rules<CrewProfileChanges> = {
  name: line(limits.name, 2),
  position: jobTitle,
  location: line(limits.location),
  nationality,
  dateOfBirth: (value) =>
    value === "" || (isDay(value) && value <= today()) ? value : undefined,
  gender: choice(crewGenderOptions),
  maritalStatus: choice(crewMaritalStatuses),
  heightCm: wholeNumber(100, 250),
  weightKg: wholeNumber(30, 300),
  smoker: choice(crewYesNoOptions),
  visibleTattoos: choice(crewYesNoOptions),
  phone: internationalPhone,
  email: (value) => mail(value) || undefined,
  about: writing(limits.about),
  languages,
  skills: list(oneOf(jobSkillOptions), limits.skills),
  strengths: list(oneOf(jobCharacteristicOptions), limits.strengths),
  seekingPositions: list(jobTitle, limits.seekingPositions),
  employmentTypes: list(oneOf(crewEmploymentTypes)),
  preferredRegions: list(oneOf(crewPreferredLocations)),
  workPreferences: list(oneOf(crewWorkPreferences)),
  availability: (value) =>
    isCrewAvailabilityStatus(value) ? value : undefined,
};

const experienceRules: Rules<CrewExperienceEntry> = {
  elsewhere: yesOrNo,
  name: line(limits.name, 1),
  position: jobTitle,
  // Work that begins this month counts, whatever the day is.
  startDate: (value) =>
    isDay(value) && value.slice(0, 7) <= today().slice(0, 7)
      ? value
      : undefined,
  endDate: dayOrNothing,
  yachtType: choice(crewYachtTypes),
  yachtProgram: choice(crewYachtPrograms),
  yachtSize: (value) =>
    value === "" || isYachtSize(value) ? value : undefined,
  location: line(limits.location),
  duties: writing(limits.duties),
  referencesOnRequest: yesOrNo,
  references: list(reference, limits.references),
};

const referenceRules: Rules<ExperienceReference> = {
  name: line(limits.name, 1),
  role: line(limits.name),
  phone: anyPhone,
  email: mail,
};

const certificateRules: Rules<CrewCertificateEntry> = {
  name: line(160, 1),
  validUntil: dayOrNothing,
  neverExpires: yesOrNo,
  onCv: yesOrNo,
};

/** Checks what somebody changed on their profile. */
export function checkCrewProfile(changes: Record<string, unknown>) {
  return check(profileRules, changes);
}

/** Checks an experience. It is always sent as a whole. */
export function checkCrewExperience(entry: Record<string, unknown>) {
  const checked = check(experienceRules, whole(experienceRules, entry));
  const { startDate, endDate } = checked.values;
  if (startDate && endDate && endDate < startDate) {
    checked.problems.push("endDate");
  }
  return checked;
}

/** Checks one person who can tell about the work. */
export function checkReference(entry: Record<string, unknown>) {
  return check(referenceRules, whole(referenceRules, entry));
}

/** Checks one paper. */
export function checkCertificate(entry: Record<string, unknown>) {
  return check(certificateRules, whole(certificateRules, entry));
}

function check<Values>(
  rules: Rules<Values>,
  given: Record<string, unknown>,
): Checked<Values> {
  const values: Partial<Values> = {};
  const problems: Array<keyof Values & string> = [];
  for (const [name, entered] of Object.entries(given)) {
    const field = name as keyof Values & string;
    // Nothing gets through that has no rule.
    const value = Object.hasOwn(rules, field)
      ? rules[field](entered)
      : undefined;
    if (value === undefined) problems.push(field);
    else values[field] = value;
  }
  return { values, problems };
}

/** With every field, so that one that was left out is a problem. */
function whole(rules: object, given: Record<string, unknown>) {
  const nothing = Object.keys(rules).map((field) => [field, undefined]);
  return { ...Object.fromEntries(nothing), ...given };
}

/** One line of text. */
function line(longest: number, shortest = 0): Rule<string> {
  return (value) => {
    if (typeof value !== "string") return undefined;
    const text = value.replace(/[\s\p{Cc}]+/gu, " ").trim();
    return text.length >= shortest && text.length <= longest ? text : undefined;
  };
}

/** A longer text that keeps its paragraphs. */
function writing(longest: number): Rule<string> {
  return (value) => {
    if (typeof value !== "string") return undefined;
    const text = value
      .replace(/\r\n?/g, "\n")
      .replace(/[^\P{Cc}\n]/gu, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return text.length <= longest ? text : undefined;
  };
}

/** Up to so many entries, each by the same rule and none of them twice. */
function list<Entry>(rule: Rule<Entry>, most = 50): Rule<Entry[]> {
  return (value) => {
    if (!Array.isArray(value) || value.length > most) return undefined;
    const entries = value.map(rule);
    return entries.includes(undefined)
      ? undefined
      : ([...new Set(entries)] as Entry[]);
  };
}

function oneOf<Word extends string>(known: readonly Word[]): Rule<Word> {
  return (value) => known.find((word) => word === value);
}

/** One of the known words, or nothing chosen. */
function choice(known: readonly string[]): Rule<string> {
  return (value) => (value === "" ? "" : oneOf(known)(value));
}

function yesOrNo(value: unknown) {
  return typeof value === "boolean" ? value : undefined;
}

function wholeNumber(smallest: number, largest: number): Rule<number | null> {
  return (value) =>
    value === null ||
    (typeof value === "number" &&
      Number.isInteger(value) &&
      value >= smallest &&
      value <= largest)
      ? value
      : undefined;
}

function jobTitle(value: unknown) {
  const title = line(limits.name, 1)(value);
  return title && canonicalPosition(title);
}

function nationality(value: unknown) {
  if (value === "") return "";
  const country = countryOptionFromNationalityValue(value);
  return country && nationalityStorageValue(country);
}

function mail(value: unknown) {
  const address = line(limits.email)(value);
  return !address || isEmailAddress(address) ? address : undefined;
}

/** A number as people write it: "0532 000 00 00". */
function anyPhone(value: unknown) {
  const number = line(limits.phone)(value);
  if (!number) return number;
  const digits = number.replace(/\D/g, "").length;
  return /^\+?[\d\s()./-]+$/.test(number) && digits >= 5 && digits <= 15
    ? number
    : undefined;
}

/** A number that works from every country: "+90 532 000 00 00". */
function internationalPhone(value: unknown) {
  const number = anyPhone(value)?.replace(/^00/, "+");
  return !number || number.startsWith("+") ? number : undefined;
}

function languages(value: unknown) {
  const spoken = list(language, limits.languages)(value);
  return spoken?.filter(
    ({ name }, place) =>
      spoken.findIndex((earlier) => earlier.name === name) === place,
  );
}

function language(value: unknown): CrewLanguage | undefined {
  const { name, level } = (value || {}) as Partial<CrewLanguage>;
  const known = {
    name: line(limits.language, 1)(name),
    level: oneOf(crewLanguageLevels)(level),
  };
  return known.name && known.level ? (known as CrewLanguage) : undefined;
}

function reference(value: unknown) {
  if (!value || typeof value !== "object") return undefined;
  const { values, problems } = checkReference(value as ExperienceReference);
  return problems.length ? undefined : (values as ExperienceReference);
}

function isYachtSize(value: unknown): value is string {
  return (
    typeof value === "string" && /^[1-9]\d{0,2}(\.\d)? (m|ft)$/.test(value)
  );
}

function dayOrNothing(value: unknown) {
  return value === "" || isDay(value) ? value : undefined;
}

function isDay(value: unknown): value is string {
  return isCalendarDay(value) && value >= "1900";
}

/** The day where it begins first: nobody's today is ever refused. */
function today() {
  return new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);
}
