import { formatCountryWithFlag } from "../lib/countries";
import { translatePhrase, type Language } from "../lib/i18n";
import {
  formatJobEmploymentType,
  formatJobSalaryPeriod,
  formatJobYachtProgram,
  formatJobYachtType,
  isJobTeamCouple,
  type PublicJobCard,
} from "../lib/jobPosts";
import {
  parsePublicJobSearchParams,
  publicJobSearchParams,
  type PublicJobSearchFilters,
} from "../lib/publicJobSearch";
import { publicJobSearchTaxonomy } from "../lib/publicJobSearchConfig";
import type { SearchPage } from "../lib/searchList";
import { departmentLabel, positionLabel } from "../lib/yachtLabels";
import { formatJobSalary } from "./job-data";

/** What the address of the page asks for; null when it makes no sense. */
export function readJobSearch(params: URLSearchParams) {
  const wanted = parsePublicJobSearchParams(params, publicJobSearchTaxonomy);
  return wanted.ok ? wanted.filters : null;
}

/** The address of the job list for a search. */
export function jobSearchPath(filters: PublicJobSearchFilters) {
  const search = publicJobSearchParams(filters).toString();
  return search ? `/jobs?${search}` : "/jobs";
}

export function readJobPage(answer: unknown): SearchPage<PublicJobCard> | null {
  const page = answer as {
    jobs?: PublicJobCard[];
    total?: number;
    nextCursor?: string | null;
  } | null;
  return Array.isArray(page?.jobs) && typeof page.total === "number"
    ? { entries: page.jobs, total: page.total, cursor: page.nextCursor ?? null }
    : null;
}

const copy = {
  en: {
    everything: "Every job post",
    crew: "crew",
    team: "Couple or team",
    single: "One person",
    atLeast: (amount: string) => `At least ${amount}`,
    atMost: (amount: string) => `Up to ${amount}`,
  },
  tr: {
    everything: "Bütün ilanlar",
    crew: "mürettebat",
    team: "Çift veya ekip",
    single: "Tek kişi",
    atLeast: (amount: string) => `En az ${amount}`,
    atMost: (amount: string) => `En fazla ${amount}`,
  },
} as const;

type ListKey =
  | "positions"
  | "departments"
  | "employmentTypes"
  | "yachtTypes"
  | "yachtFlagCountryCodes";

type Part = {
  /** The filter in words. */
  label: string;
  /** What the filters have to say so that this one is gone. */
  without: Partial<PublicJobSearchFilters>;
};

/** What somebody looks for on the job page, one by one and in words. */
export function jobSearchParts(
  filters: PublicJobSearchFilters,
  language: Language,
): Part[] {
  const c = copy[language];
  const each = <Key extends ListKey>(
    key: Key,
    label: (value: PublicJobSearchFilters[Key][number]) => string,
  ): Part[] =>
    filters[key].map((value) => ({
      label: label(value),
      without: { [key]: filters[key].filter((other) => other !== value) },
    }));
  return [
    ...each("positions", (value) => positionLabel(value, language)),
    ...each("departments", (value) => departmentLabel(value, language)),
    { label: filters.location, without: { location: "" } },
    ...each("employmentTypes", (value) =>
      formatJobEmploymentType(value, language),
    ),
    {
      label: filters.candidateTypes.length
        ? filters.candidateTypes.some(isJobTeamCouple)
          ? c.team
          : c.single
        : "",
      without: { candidateTypes: [] },
    },
    ...each("yachtTypes", (value) => formatJobYachtType(value, language)),
    {
      label: filters.yachtProgram
        ? formatJobYachtProgram(filters.yachtProgram, language)
        : "",
      without: { yachtProgram: null },
    },
    ...each("yachtFlagCountryCodes", (code) =>
      translatePhrase(formatCountryWithFlag(code), language),
    ),
    {
      label: range(
        filters.yachtLengthMinMetres,
        filters.yachtLengthMaxMetres,
        "m",
        c,
      ),
      without: { yachtLengthMinMetres: null, yachtLengthMaxMetres: null },
    },
    {
      label: range(
        filters.crewMemberCountMin,
        filters.crewMemberCountMax,
        c.crew,
        c,
      ),
      without: { crewMemberCountMin: null, crewMemberCountMax: null },
    },
    {
      label: salary(filters, language),
      without: {
        salaryCurrency: null,
        salaryPeriod: null,
        salaryMin: null,
        salaryMax: null,
        // Salaries can only be put in order in one currency.
        ...(filters.sort.startsWith("salary_")
          ? { sort: "newest" as const }
          : {}),
      },
    },
  ].filter((part) => part.label);
}

/** A kept search in words. */
export function jobSearchLabel(search: string, language: Language) {
  const filters = readJobSearch(new URLSearchParams(search));
  if (!filters) return search;
  const words = [
    filters.query && `“${filters.query}”`,
    ...jobSearchParts(filters, language).map((part) => part.label),
  ];
  return words.filter(Boolean).join(" · ") || copy[language].everything;
}

function salary(filters: PublicJobSearchFilters, language: Language) {
  const { salaryCurrency: currency, salaryPeriod: period } = filters;
  if (!currency || !period) return "";
  return (
    formatJobSalary(
      { min: filters.salaryMin, max: filters.salaryMax, currency, period },
      language,
    ) ||
    `${currency} / ${formatJobSalaryPeriod(period, language).toLocaleLowerCase(language)}`
  );
}

function range(
  from: number | null,
  to: number | null,
  unit: string,
  { atLeast, atMost }: (typeof copy)[Language],
) {
  if (from === null) return to === null ? "" : atMost(`${to} ${unit}`);
  return to === null ? atLeast(`${from} ${unit}`) : `${from}–${to} ${unit}`;
}
