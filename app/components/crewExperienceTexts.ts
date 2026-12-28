import {
  crewExperienceBreakdownFromDateRanges,
  otherWorkExperienceMarker,
} from "../lib/crewExperience";
import type { CrewExperience } from "../lib/crewProfile";
import { formatPeriod } from "../lib/dates";
import { translatePhrase } from "../lib/i18n";
import type { Language } from "../lib/languages";

/** How many years somebody has worked on yachts, and how many elsewhere. */
export function experienceYears(experiences: readonly CrewExperience[]) {
  return crewExperienceBreakdownFromDateRanges(
    experiences.map(({ elsewhere, startDate, endDate }) => ({
      yacht_type: elsewhere ? otherWorkExperienceMarker : "",
      start_date: startDate,
      end_date: endDate,
    })),
  );
}

/** When somebody worked there: "Mar 2024 – Oct 2025". */
export function experienceTime(
  { startDate, endDate }: CrewExperience,
  language: Language,
) {
  return startDate ? formatPeriod(startDate, endDate, language) : "";
}

/** What kind of yacht it was: "Motor yacht · Private · 45 m". */
export function yachtDetails(
  { yachtType, yachtProgram, yachtSize }: CrewExperience,
  language: Language,
) {
  return [
    translatePhrase(yachtType, language),
    translatePhrase(yachtProgram, language),
    language === "tr" ? yachtSize.replace(".", ",") : yachtSize,
  ]
    .filter(Boolean)
    .join(" · ");
}
