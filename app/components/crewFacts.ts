import { formatCrewExperienceDuration } from "../lib/crewExperience";
import type { Language } from "../lib/languages";
import { crewAvailabilityLabel, nationalityLabel } from "./crewProfileTexts";
import type { ShortFact } from "./search/ListingHead";

const copy = {
  en: {
    onYachts: (years: string) => `${years} on yachts`,
    elsewhere: (years: string) => `${years} in other work`,
    references: (count: number) =>
      count === 1 ? "1 reference" : `${count} references`,
    completeProfile: "Complete profile",
  },
  tr: {
    onYachts: (years: string) => `Yatta ${years}`,
    elsewhere: (years: string) => `Yat dışında ${years}`,
    references: (count: number) => `${count} referans`,
    completeProfile: "Eksiksiz profil",
  },
};

export type DescribedCrew = {
  availabilityStatus?: string;
  nationality: string;
  /** Years on yachts; an application knows them only as a whole number. */
  experienceYears: number;
  yachtExperienceYears?: number;
  otherExperienceYears?: number;
  referenceCount?: number;
  premiumProfile: boolean;
};

/**
 * Somebody in a few words, on their card and at the top of their profile.
 * Only what is known is shown.
 */
export function crewFacts(crew: DescribedCrew, language: Language) {
  const c = copy[language];
  const { availabilityStatus: available, referenceCount: references } = crew;
  const years = (
    count: number | undefined,
    words: (years: string) => string,
  ) => (count ? words(formatCrewExperienceDuration(count, language)) : "");
  const facts: ShortFact[] = [
    {
      label: available ? crewAvailabilityLabel(available, language) : "",
      tone: available === "Available" ? "success" : "warning",
    },
    { label: nationalityLabel(crew.nationality, language) },
    {
      label: years(
        crew.yachtExperienceYears ?? crew.experienceYears,
        c.onYachts,
      ),
    },
    { label: years(crew.otherExperienceYears, c.elsewhere) },
    { label: references ? c.references(references) : "" },
    { label: crew.premiumProfile ? c.completeProfile : "" },
  ];
  return facts.filter((fact) => fact.label);
}
