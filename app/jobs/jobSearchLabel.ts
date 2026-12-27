import { formatCountryWithFlag } from "../lib/countries";
import { translatePhrase, type Language } from "../lib/i18n";
import {
  formatJobEmploymentType,
  formatJobYachtProgram,
  formatJobYachtType,
  isJobTeamCouple,
} from "../lib/jobPosts";
import { parsePublicJobSearchParams } from "../lib/publicJobSearch";
import { publicJobSearchTaxonomy } from "../lib/publicJobSearchConfig";
import { departmentLabel, positionLabel } from "../lib/yachtLabels";
import { formatJobSalary } from "./job-data";

const copy = {
  en: {
    everything: "Every job post",
    crew: "crew",
    team: "Couple or team",
    single: "One person",
    atLeast: (amount: string) => `${amount} and more`,
    atMost: (amount: string) => `up to ${amount}`,
  },
  tr: {
    everything: "Bütün ilanlar",
    crew: "mürettebat",
    team: "Çift veya ekip",
    single: "Tek kişi",
    atLeast: (amount: string) => `${amount} ve üzeri`,
    atMost: (amount: string) => `en fazla ${amount}`,
  },
} as const;

/** What somebody looks for on the job page, in words. */
export function jobSearchLabel(search: string, language: Language) {
  const c = copy[language];
  const wanted = parsePublicJobSearchParams(
    new URLSearchParams(search),
    publicJobSearchTaxonomy,
  );
  if (!wanted.ok) return search;
  const { filters } = wanted;
  const words = [
    filters.query && `“${filters.query}”`,
    ...filters.positions.map((position) => positionLabel(position, language)),
    ...filters.departments.map((name) => departmentLabel(name, language)),
    filters.location,
    ...filters.employmentTypes.map((type) =>
      formatJobEmploymentType(type, language),
    ),
    ...filters.candidateTypes.map((type) =>
      isJobTeamCouple(type) ? c.team : c.single,
    ),
    ...filters.yachtTypes.map((type) => formatJobYachtType(type, language)),
    filters.yachtProgram &&
      formatJobYachtProgram(filters.yachtProgram, language),
    ...filters.yachtFlagCountryCodes.map((code) =>
      translatePhrase(formatCountryWithFlag(code), language),
    ),
    range(filters.yachtLengthMinMetres, filters.yachtLengthMaxMetres, "m", c),
    range(filters.crewMemberCountMin, filters.crewMemberCountMax, c.crew, c),
    filters.salaryCurrency &&
      filters.salaryPeriod &&
      formatJobSalary(
        {
          min: filters.salaryMin,
          max: filters.salaryMax,
          currency: filters.salaryCurrency,
          period: filters.salaryPeriod,
        },
        language,
      ),
  ];
  return [...new Set(words.filter(Boolean))].join(" · ") || c.everything;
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
