import type { Language } from "./languages";
import { formatNumber } from "./numbers";
import { clockOf, workPeriods, type RestRule } from "./restHours";

export const ruleTexts: Record<RestRule, Readonly<Record<Language, string>>> = {
  day: {
    en: "Less than 10 hours of rest within 24 hours",
    tr: "24 saat içinde 10 saatten az dinlenme",
  },
  long: {
    en: "No rest of 6 hours without a break",
    tr: "Kesintisiz 6 saatlik dinlenme yok",
  },
  stretch: {
    en: "More than 14 hours between two rests",
    tr: "İki dinlenme arasında 14 saatten fazla süre",
  },
  week: {
    en: "Less than 77 hours of rest within 7 days",
    tr: "7 gün içinde 77 saatten az dinlenme",
  },
};

/** 14.5 hours */
export function restHoursText(hours: number, language: Language) {
  const shown = formatNumber(hours, language);
  return language === "tr"
    ? `${shown} saat`
    : `${shown} ${hours === 1 ? "hour" : "hours"}`;
}

/** 08:00–12:00, 13:00–17:00 */
export function workText(work: string, language: Language) {
  const periods = workPeriods(work);
  if (!periods.length) return language === "tr" ? "Çalışmadı" : "Day off";
  return periods
    .map(({ from, to }) => `${clockOf(from)}–${clockOf(to)}`)
    .join(", ");
}

/** Wed 30 Dec */
export function weekdayText(day: string, language: Language) {
  const time = Date.parse(`${day}T12:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(language === "tr" ? "tr-TR" : "en-GB", {
      ...options,
      timeZone: "UTC",
    }).format(time);
  return `${part({ weekday: "short" })} ${part({ day: "numeric", month: "short" })}`;
}

/**
 * The words of the record that is signed. A port asks for it in English,
 * whatever is spoken on board.
 */
export const recordWords = {
  en: {
    kind: "Record of hours of work and rest",
    file: "hours of rest",
    day: "Day",
    hours: "Work (filled), 00:00–24:00",
    rest: "Rest",
    week: "7 days",
    notes: "Notes",
    crew: "Seafarer",
    captain: "Master",
    confirmed: "Confirmed on BlueDeck",
    signature: "Date and signature",
    rules:
      "Rules used for the check (Maritime Labour Convention, 2006): at least 10 hours of rest within any 24 hours, divided into no more than two periods of which one has at least 6 hours, no more than 14 hours between two of them, and at least 77 hours within any 7 days.",
  },
  tr: {
    kind: "Çalışma ve dinlenme saatleri kaydı",
    file: "dinlenme saatleri",
    day: "Gün",
    hours: "Çalışma (dolu)",
    rest: "Dinlenme",
    week: "7 gün",
    notes: "Notlar",
    crew: "Çalışan",
    captain: "Kaptan",
    confirmed: "BlueDeck’te onaylandı",
    signature: "Tarih ve imza",
    rules:
      "Denetimde kullanılan kurallar (Denizcilik Çalışma Sözleşmesi, 2006): 24 saat içinde en az 10 saat dinlenme, en fazla iki bölüm, bunlardan biri en az 6 saat; iki dinlenme arası en fazla 14 saat; 7 gün içinde en az 77 saat dinlenme.",
  },
} satisfies Record<Language, Record<string, string>>;
