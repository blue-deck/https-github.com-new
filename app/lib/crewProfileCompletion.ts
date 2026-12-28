import { parseCrewDiscoverySettings } from "./crewDiscovery";
import {
  crewExperienceBreakdownFromDateRanges,
  crewExperienceYearsFromDateRanges,
  otherWorkExperienceMarker,
} from "./crewExperience";

export const premiumProfileCompletionThreshold = 85;

export type CompletionProfile = {
  profile_photo_url?: unknown;
  full_name?: unknown;
  current_position?: unknown;
  current_positions?: unknown;
  date_of_birth?: unknown;
  nationality?: unknown;
  gender?: unknown;
  height_cm?: unknown;
  weight_kg?: unknown;
  smoker?: unknown;
  visible_tattoos?: unknown;
  phone?: unknown;
  email?: unknown;
  location?: unknown;
  bio?: unknown;
  languages?: unknown;
  personal_skills?: unknown;
  personal_characteristics?: unknown;
  seeking_positions?: unknown;
  work_preferences?: unknown;
  notes?: unknown;
};

export type CompletionExperience = {
  id?: unknown;
  yacht_name?: unknown;
  yacht_type?: unknown;
  yacht_program?: unknown;
  yacht_size?: unknown;
  location?: unknown;
  position?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  description?: unknown;
};

/** The parts of a profile that can still be filled in. */
export type ProfilePart =
  | "photo"
  | "basics"
  | "personal"
  | "about"
  | "experience"
  | "languages"
  | "skills"
  | "wishes";

export type ProfileCompletion = {
  /** From 0 to 100. */
  percent: number;
  complete: boolean;
  /** Where something is missing; what would help the most comes first. */
  missing: ProfilePart[];
};

const experienceMetadataPrefix = "__BLUDECK_EXPERIENCE_META__";

type CompletionInput = {
  profile: CompletionProfile;
  experiences: CompletionExperience[];
};

export function calculateCrewProfileCompletion(input: CompletionInput) {
  const checks = completionChecks(input);
  const totalWeight = checks.reduce((sum, item) => sum + item.weight, 0);
  const completedWeight = checks.reduce(
    (sum, item) => sum + item.ratio * item.weight,
    0,
  );

  return Math.max(
    0,
    Math.min(100, Math.round((completedWeight / totalWeight) * 100)),
  );
}

/** What the owner of a profile is told about it. */
export function describeProfileCompletion(
  input: CompletionInput,
): ProfileCompletion {
  const lost = new Map<ProfilePart, number>();
  for (const { part, ratio, weight } of completionChecks(input)) {
    lost.set(part, (lost.get(part) || 0) + (1 - ratio) * weight);
  }
  const percent = calculateCrewProfileCompletion(input);
  return {
    percent,
    complete: isPremiumCrewProfile(percent),
    missing: [...lost]
      .filter(([, weight]) => weight >= 0.5)
      .sort(([, first], [, second]) => second - first)
      .map(([part]) => part),
  };
}

function completionChecks({ profile, experiences }: CompletionInput): Array<{
  part: ProfilePart;
  ratio: number;
  weight: number;
}> {
  const discovery = parseCrewDiscoverySettings(text(profile.notes));
  const visibleSkills = [
    ...stringArray(profile.personal_skills),
    ...stringArray(profile.personal_characteristics),
  ];
  const visiblePreferences = Array.from(
    new Set([
      ...stringArray(profile.seeking_positions),
      ...stringArray(profile.work_preferences),
      ...discovery.preferredLocations,
      ...discovery.employmentTypes,
    ]),
  );
  const visibleLanguages = languageEntries(profile.languages);
  // Two are enough: whoever has only begun can have a complete profile too.
  const [best = 0, second = 0] = experiences
    .map(normalizeCompletionExperience)
    .map(experienceCompletionRatio)
    .sort((first, next) => next - first);

  return [
    {
      part: "photo",
      ratio: text(profile.profile_photo_url) ? 1 : 0,
      weight: 8,
    },
    { part: "basics", ratio: text(profile.full_name) ? 1 : 0, weight: 5 },
    { part: "basics", ratio: currentPosition(profile) ? 1 : 0, weight: 5 },
    {
      part: "basics",
      ratio: filledRatio([profile.phone, profile.email, profile.location]),
      weight: 12,
    },
    { part: "basics", ratio: text(profile.nationality) ? 1 : 0, weight: 2 },
    {
      part: "personal",
      ratio: filledRatio([
        profile.date_of_birth,
        profile.gender,
        profile.height_cm,
        profile.weight_kg,
        profile.smoker,
        profile.visible_tattoos,
      ]),
      weight: 12,
    },
    { part: "about", ratio: textCompletionRatio(profile.bio, 200), weight: 14 },
    { part: "experience", ratio: (best + second) / 2, weight: 24 },
    {
      part: "languages",
      ratio: Math.min(visibleLanguages.length / 2, 1),
      weight: 6,
    },
    {
      part: "skills",
      ratio: Math.min(visibleSkills.length / 6, 1),
      weight: 8,
    },
    {
      part: "wishes",
      ratio: Math.min(visiblePreferences.length / 5, 1),
      weight: 4,
    },
  ];
}

export function crewExperienceYears(
  experiences: CompletionExperience[],
  currentDate = new Date(),
) {
  return crewExperienceYearsFromDateRanges(
    experiences.map(normalizeCompletionExperience),
    currentDate,
  );
}

export function crewExperienceBreakdown(
  experiences: CompletionExperience[],
  currentDate = new Date(),
) {
  return crewExperienceBreakdownFromDateRanges(
    experiences.map(normalizeCompletionExperience),
    currentDate,
  );
}

export function isPremiumCrewProfile(completionPercent: number) {
  return completionPercent > premiumProfileCompletionThreshold;
}

function currentPosition(profile: CompletionProfile) {
  return (
    text(profile.current_position) ||
    stringArray(profile.current_positions)[0] ||
    ""
  );
}

/**
 * An application keeps what was written when it was sent. In old ones the
 * yacht of an experience stands in front of its description.
 */
function normalizeCompletionExperience(
  experience: CompletionExperience,
): CompletionExperience {
  const rawDescription = text(experience.description);
  if (!rawDescription.startsWith(experienceMetadataPrefix)) {
    return experience;
  }

  const lineBreak = rawDescription.indexOf("\n");
  const metadataText = rawDescription
    .slice(
      experienceMetadataPrefix.length,
      lineBreak === -1 ? undefined : lineBreak,
    )
    .trim();
  const description =
    lineBreak === -1 ? "" : rawDescription.slice(lineBreak + 1);

  try {
    const metadata = JSON.parse(metadataText) as Record<string, unknown>;
    return {
      ...experience,
      yacht_type: text(experience.yacht_type) || text(metadata.yacht_type),
      yacht_program:
        text(experience.yacht_program) || text(metadata.yacht_program),
      yacht_size: text(experience.yacht_size) || text(metadata.yacht_size),
      location: text(experience.location) || text(metadata.location),
      description,
    };
  } catch {
    return { ...experience, description };
  }
}

function experienceCompletionRatio(experience: CompletionExperience) {
  const isOtherWork = text(experience.yacht_type) === otherWorkExperienceMarker;
  // Whoever still works there has no end date: it is never missing.
  const fields = [
    text(experience.yacht_name),
    text(experience.position),
    text(experience.start_date),
    text(experience.location),
    isOtherWork ? "other-work" : text(experience.yacht_type),
    isOtherWork ? "other-work" : text(experience.yacht_program),
    isOtherWork ? "other-work" : text(experience.yacht_size),
  ];
  const fieldScore = filledRatio(fields) * 0.5;
  const dutiesScore = textCompletionRatio(experience.description, 160) * 0.5;
  return fieldScore + dutiesScore;
}

function filledRatio(values: unknown[]) {
  if (values.length === 0) return 0;
  const filled = values.filter((value) => {
    if (typeof value === "number") return Number.isFinite(value) && value > 0;
    return Boolean(text(value));
  }).length;
  return filled / values.length;
}

function textCompletionRatio(value: unknown, fullLength: number) {
  return Math.min(text(value).length / fullLength, 1);
}

function languageEntries(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const entry = item as Record<string, unknown>;
    return Boolean(text(entry.name) && text(entry.level));
  });
}

function stringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
