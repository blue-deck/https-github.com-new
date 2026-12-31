import { hoursText } from "./careTexts";
import { formatDay, formatMonth } from "./dates";
import type { Language } from "./languages";
import {
  durationText,
  litresText,
  logKindLabels,
  logTitle,
  milesText,
  timesText,
  weatherText,
} from "./logTexts";
import {
  recordStyles as styles,
  saveRecordPdf,
  tableBlocks,
} from "./recordPdf";
import {
  logTotals,
  minutesUnderway,
  type LogEntry,
  type YachtLog,
} from "./yachtLog";

const texts = {
  en: {
    kind: "Logbook",
    file: "logbook",
    day: "Date",
    what: "Entry",
    times: "Time",
    weather: "Weather and engines",
    notes: "Notes",
    who: "Written by",
    people: (count: number) => `${count} on board`,
    hint: "Kept with BlueDeck. It does not replace the official logbook of the flag state.",
  },
  tr: {
    kind: "Seyir defteri",
    file: "seyir defteri",
    day: "Tarih",
    what: "Kayıt",
    times: "Saat",
    weather: "Hava ve makineler",
    notes: "Notlar",
    who: "Yazan",
    people: (count: number) => `${count} kişi`,
    hint: "BlueDeck ile tutulmuştur. Bayrak devletinin istediği resmî gemi jurnalinin yerine geçmez.",
  },
} as const;

/** One month of the logbook, the first day first. */
export async function downloadLogPdf(
  { yacht, month, entries }: YachtLog,
  language: Language,
) {
  const t = texts[language];
  const { distance, minutes, fuel } = logTotals(entries);
  const lines = (...parts: string[]) => parts.filter(Boolean).join("\n");
  await saveRecordPdf({
    kind: t.kind,
    name: yacht.name,
    about: [
      formatMonth(month, language),
      distance ? milesText(distance, language) : "",
      minutes ? durationText(minutes, language) : "",
      fuel ? litresText(fuel, language) : "",
    ]
      .filter(Boolean)
      .join(" · "),
    file: `${yacht.name} ${t.file} ${month}`,
    language,
    orientation: "landscape",
    blocks: (tools) => {
      const { stack, text } = tools;
      const written = ({ kind }: LogEntry) =>
        kind === "note" || kind === "incident";
      return [
        ...tableBlocks(
          tools,
          [
            { label: t.day, share: 1.3 },
            { label: t.what, share: 2.8 },
            { label: t.times, share: 1.7 },
            { label: t.weather, share: 2.6 },
            { label: t.notes, share: 3.6 },
            { label: t.who, share: 1.5 },
          ],
          [...entries].reverse().map((entry) => {
            const under = minutesUnderway(entry);
            return [
              formatDay(entry.day, language),
              stack(
                text(
                  written(entry)
                    ? logKindLabels[entry.kind][language]
                    : // The arrow of the page is in none of the fonts here.
                      logTitle(entry, language).replace("→", "–"),
                  styles.strong,
                ),
                text(
                  lines(
                    entry.kind !== "voyage" ? entry.toPlace : "",
                    entry.people ? t.people(entry.people) : "",
                    entry.takingPart
                      .map(({ name }) => name)
                      .filter(Boolean)
                      .join(", "),
                  ),
                  styles.small,
                ),
              ),
              lines(
                timesText(entry, language),
                under && entry.kind === "voyage"
                  ? durationText(under, language)
                  : "",
                entry.distance ? milesText(entry.distance, language) : "",
              ),
              lines(
                weatherText(entry, language),
                ...entry.engineHours.map(
                  ({ name, hours }) => `${name}: ${hoursText(hours, language)}`,
                ),
              ),
              entry.details,
              entry.createdBy,
            ];
          }),
        ),
        { gap: 18, part: text(t.hint, styles.small) },
      ];
    },
  });
}
