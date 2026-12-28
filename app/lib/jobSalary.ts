import type { Language } from "./languages";
import type { JobSalary } from "./jobPosts";

const periods: Record<JobSalary["period"], Record<Language, string>> = {
  day: { en: "day", tr: "gün" },
  week: { en: "week", tr: "hafta" },
  month: { en: "month", tr: "ay" },
  year: { en: "year", tr: "yıl" },
};

const words = {
  en: { from: "From", upTo: "Up to" },
  tr: { from: "En az", upTo: "En fazla" },
};

/** What a job pays, such as "€2,500 – €3,000 / month". */
export function formatJobSalary(salary: JobSalary | null, language: Language) {
  if (!salary) return "";
  const { min, max, currency } = salary;
  const amount = (value: number) =>
    new Intl.NumberFormat(language === "tr" ? "tr-TR" : "en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
    }).format(value);
  const range =
    min === null
      ? max !== null && `${words[language].upTo} ${amount(max)}`
      : max === null
        ? `${words[language].from} ${amount(min)}`
        : min === max
          ? amount(min)
          : `${amount(min)} – ${amount(max)}`;
  return range ? `${range} / ${periods[salary.period][language]}` : "";
}
