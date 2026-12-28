import type { ShortFact } from "../../components/search/ListingHead";
import { formatDay } from "../../lib/dates";
import type { Language } from "../../lib/languages";
import {
  formatJobEmploymentType,
  formatJobYachtLength,
  formatJobYachtProgram,
  formatJobYachtType,
  isJobTeamCouple,
  type PublicJobCard,
} from "../../lib/jobPosts";

const copy = {
  en: { starts: (day: string) => `Starts ${day}`, team: "Couple or team" },
  tr: { starts: (day: string) => `Başlangıç ${day}`, team: "Çift veya ekip" },
};

/**
 * A job post in a few words, on its card and at the top of its page. Only
 * what the employer has filled in is shown.
 */
export function jobFacts(job: PublicJobCard, language: Language): ShortFact[] {
  const c = copy[language];
  const yacht = [
    job.yachtType && formatJobYachtType(job.yachtType, language),
    job.yachtLength !== null &&
      job.yachtLengthUnit &&
      formatJobYachtLength(job.yachtLength, job.yachtLengthUnit, language),
  ];
  return [
    formatJobEmploymentType(job.employmentType, language),
    yacht.filter(Boolean).join(" · "),
    job.yachtProgram && formatJobYachtProgram(job.yachtProgram, language),
    job.startDate && c.starts(formatDay(job.startDate, language)),
    isJobTeamCouple(job.candidateType) && c.team,
  ].flatMap((label) => (label ? [{ label }] : []));
}
