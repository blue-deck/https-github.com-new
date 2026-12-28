import type { Language } from "./languages";
import { localDay } from "./checklists";

const locales: Record<Language, string> = { en: "en-GB", tr: "tr-TR" };

/** A date stays what it is; a moment falls on a day of the member's own. */
function calendarDay(value: string | null | undefined) {
  if (!value?.includes("T")) return (value || "").slice(0, 10);
  const moment = new Date(value);
  return Number.isNaN(moment.getTime()) ? "" : localDay(moment);
}

/** A day as people write it: 12 Mar 2027. */
export function formatDay(day: string | null | undefined, language: Language) {
  const time = Date.parse(`${calendarDay(day)}T12:00:00Z`);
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

/** From one month to another: Mar 2024 – Oct 2025. Without an end it goes on. */
export function formatPeriod(start: string, end: string, language: Language) {
  const month = new Intl.DateTimeFormat(locales[language], {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const from = month.format(Date.parse(`${start.slice(0, 7)}-15`));
  const until = end
    ? month.format(Date.parse(`${end.slice(0, 7)}-15`))
    : language === "tr"
      ? "devam ediyor"
      : "present";
  return from === until ? from : `${from} – ${until}`;
}

/** For narrow places: the year only when it is not the current one. */
export function formatShortDay(
  day: string | null | undefined,
  language: Language,
  now = new Date(),
) {
  const time = Date.parse(`${calendarDay(day)}T12:00:00Z`);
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

/** The time of day in the member's own time zone. */
export function formatTime(value: string | Date, language: Language) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locales[language], {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Today, yesterday, or the day in the member's own time zone. */
export function formatNearDay(
  value: string,
  language: Language,
  now = new Date(),
) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = localDay(date);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day === localDay(now)) return language === "tr" ? "Bugün" : "Today";
  if (day === localDay(yesterday)) {
    return language === "tr" ? "Dün" : "Yesterday";
  }
  return formatShortDay(day, language, now);
}

/** A moment in the member's own time zone; the year only when it differs. */
export function formatMoment(
  value: string | null | undefined,
  language: Language,
  now = new Date(),
) {
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "";
  const time = formatTime(date, language);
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
