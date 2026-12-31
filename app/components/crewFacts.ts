import { formatCrewExperienceDuration } from "../lib/crewExperience";
import type { CrewProfile } from "../lib/crewProfile";
import type { Language } from "../lib/languages";
import { experienceYears } from "./crewExperienceTexts";
import { nationalityLabel } from "./crewProfileTexts";

const copy = {
  en: {
    onYachts: (years: string) => `${years} on yachts`,
    elsewhere: (years: string) => `${years} in other work`,
    references: (count: number) =>
      count === 1 ? "1 reference" : `${count} references`,
  },
  tr: {
    onYachts: (years: string) => `Yatta ${years}`,
    elsewhere: (years: string) => `Yat dışında ${years}`,
    references: (count: number) => `${count} referans`,
  },
};

/** A crew member in a few words. Only what is known is said. */
export function crewFacts(profile: CrewProfile, language: Language) {
  const c = copy[language];
  const { yachtYears, otherYears } = experienceYears(profile.experiences);
  const references = profile.experiences.flatMap((work) => work.references);
  const years = (count: number, words: (years: string) => string) =>
    count ? words(formatCrewExperienceDuration(count, language)) : "";
  return [
    nationalityLabel(profile.nationality, language),
    years(yachtYears, c.onYachts),
    years(otherYears, c.elsewhere),
    references.length ? c.references(references.length) : "",
  ].filter(Boolean);
}
