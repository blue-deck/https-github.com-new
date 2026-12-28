import { crewAvailabilityLabel } from "../components/crewProfileTexts";
import {
  countryNameForLanguage,
  countryOptionFromNationalityValue,
} from "../lib/countries";
import {
  crewSearchParams,
  personalCrewFilterKeys,
  type CrewSearchFilters,
} from "../lib/crewSearch";
import { parseCrewSearchRequest } from "../lib/crewSearchRequest";
import type { DiscoverableCrewPreview } from "../lib/findCrewData";
import { translatePhrase, type Language } from "../lib/i18n";
import { formatJobMinimumYachtExperience } from "../lib/jobPosts";
import type { SearchPage } from "../lib/searchList";
import { positionLabel } from "../lib/yachtLabels";

/** What the address of the page asks for; null when it makes no sense. */
export function readCrewSearch(params: URLSearchParams) {
  const wanted = parseCrewSearchRequest(params);
  return wanted.ok ? wanted.filters : null;
}

/** The address of Find Crew for a search. */
export function crewSearchPath(filters: CrewSearchFilters) {
  const search = crewSearchParams(filters).toString();
  return search ? `/find-crew?${search}` : "/find-crew";
}

export function readCrewPage(
  answer: unknown,
): SearchPage<DiscoverableCrewPreview> | null {
  const page = answer as {
    profiles?: DiscoverableCrewPreview[];
    total?: number;
    nextCursor?: string | null;
  } | null;
  return Array.isArray(page?.profiles) && typeof page.total === "number"
    ? {
        entries: page.profiles,
        total: page.total,
        cursor: page.nextCursor ?? null,
      }
    : null;
}

const copy = {
  en: {
    experience: {
      any: (years: string) => `${years} of experience`,
      yacht: (years: string) => `${years} on yachts`,
      other: (years: string) => `${years} in other work`,
    },
    someExperience: { yacht: "Has worked on yachts", other: "Has other work" },
    premiumOnly: "Complete profile",
    hasPhoto: "With a photo",
    hasGallery: "With more photos",
    hasTeamCouple: "Couple or team",
    maritalStatus: { Single: "Single", Married: "Married" },
    gender: { Female: "Female", Male: "Male" },
    smoker: { No: "Non-smoker", Yes: "Smoker" },
    visibleTattoos: { No: "No visible tattoos", Yes: "Visible tattoos" },
  },
  tr: {
    experience: {
      any: (years: string) => `${years} deneyim`,
      yacht: (years: string) => `Yatta ${years}`,
      other: (years: string) => `Yat dışında ${years}`,
    },
    someExperience: { yacht: "Yatta çalışmış", other: "Yat dışında çalışmış" },
    premiumOnly: "Eksiksiz profil",
    hasPhoto: "Fotoğraflı",
    hasGallery: "Galerisi olan",
    hasTeamCouple: "Çift veya ekip",
    maritalStatus: { Single: "Bekâr", Married: "Evli" },
    gender: { Female: "Kadın", Male: "Erkek" },
    smoker: { No: "Sigara içmiyor", Yes: "Sigara içiyor" },
    visibleTattoos: { No: "Görünür dövmesi yok", Yes: "Görünür dövmesi var" },
  },
} as const;

/** What can be asked about a profile with a yes. */
export const crewProfileMarks = [
  "premiumOnly",
  "hasPhoto",
  "hasGallery",
  "hasTeamCouple",
] as const;

export function crewProfileMarkLabel(
  mark: (typeof crewProfileMarks)[number],
  language: Language,
) {
  return copy[language][mark];
}

/** The answer to one of the personal filters, in words. */
export function personalFilterLabel(
  key: (typeof personalCrewFilterKeys)[number],
  value: string,
  language: Language,
) {
  const words: Readonly<Record<string, string>> = copy[language][key];
  return words[value] ?? translatePhrase(value, language);
}

/** A country as the profile has it, with its flag. */
export function nationalityLabel(value: string, language: Language) {
  const country = countryOptionFromNationalityValue(value);
  return country
    ? `${country.flag} ${countryNameForLanguage(country, language)}`
    : translatePhrase(value, language);
}

type Part = {
  /** The filter in words. */
  label: string;
  /** What the filters have to say so that this one is gone. */
  without: Partial<CrewSearchFilters>;
};

/** What somebody looks for in Find Crew, one by one and in words. */
export function crewSearchParts(
  filters: CrewSearchFilters,
  language: Language,
): Part[] {
  const c = copy[language];
  const { experienceType: type, minimumExperience: least } = filters;
  return [
    ...filters.positions.map((value) => ({
      label: positionLabel(value, language),
      without: {
        positions: filters.positions.filter((other) => other !== value),
      },
    })),
    {
      label:
        filters.availability &&
        crewAvailabilityLabel(filters.availability, language),
      without: { availability: "" },
    },
    {
      label:
        filters.nationality && nationalityLabel(filters.nationality, language),
      without: { nationality: "" },
    },
    {
      label: least
        ? c.experience[type](formatJobMinimumYachtExperience(least, language))
        : type === "any"
          ? ""
          : c.someExperience[type],
      without: { experienceType: "any" as const, minimumExperience: null },
    },
    ...crewProfileMarks.map((mark) => ({
      label: filters[mark] ? c[mark] : "",
      without: { [mark]: false },
    })),
    ...personalCrewFilterKeys.map((key) => ({
      label: filters[key] && personalFilterLabel(key, filters[key], language),
      without: { [key]: "" },
    })),
  ].filter((part) => part.label);
}
