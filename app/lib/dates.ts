import type { Language } from "./i18n";
import { localDay } from "./checklists";

const locales: Record<Language, string> = { en: "en-GB", tr: "tr-TR" };

/** A calendar day (YYYY-MM-DD) as people write it: 12 Mar 2027. */
export function formatDay(day: string | null | undefined, language: Language) {
  const time = Date.parse(`${(day || "").slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(time)) return "";
  return new Intl.DateTimeFormat(locales[language], {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(time);
}

/** A month (YYYY-MM) as people write it: March 2027. */
export function formatMonth(month: string, language: Language) {
  const time = Date.parse(`${month.slice(0, 7)}-15T12:00:00Z`);
  if (!Number.isFinite(time)) return "";
  return new Intl.DateTimeFormat(locales[language], {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(time);
}

/** For narrow places: the year only when it is not the current one. */
export function formatShortDay(
  day: string | null | undefined,
  language: Language,
  now = new Date(),
) {
  const time = Date.parse(`${(day || "").slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(time)) return "";
  if (new Date(time).getUTCFullYear() !== now.getFullYear()) {
    return formatDay(day, language);
  }
  return new Intl.DateTimeFormat(locales[language], {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(time);
}

/** A moment in the member's own time zone; the year only when it differs. */
export function formatMoment(
  value: string | null | undefined,
  language: Language,
  now = new Date(),
) {
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "";
  const time = new Intl.DateTimeFormat(locales[language], {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  if (localDay(date) === localDay(now)) {
    return language === "tr" ? `Bugün ${time}` : `Today ${time}`;
  }
  const day = new Intl.DateTimeFormat(locales[language], {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
  return `${day}, ${time}`;
}
