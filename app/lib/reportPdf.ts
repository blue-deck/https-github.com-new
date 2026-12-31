import { dueText, serviceLabel } from "./careTexts";
import { localDay } from "./checklists";
import { formatMonth, formatShortDay } from "./dates";
import { expenseCategoryLabels } from "./expenseTexts";
import type { Language } from "./languages";
import {
  durationText,
  litresText,
  logTitle,
  milesText,
  weatherText,
} from "./logTexts";
import { formatMoney } from "./numbers";
import type { PdfBlock } from "./pdfLayout";
import {
  recordStyles as styles,
  saveRecordPdf,
  tableBlocks,
  type PdfColumn,
  type PdfTools,
} from "./recordPdf";
import { kindLabels, priorityLabels, statusLabels } from "./workLabels";
import { serviceState, sortServices } from "./yachtCare";
import { expenseCategories, totalsByCurrency } from "./yachtExpenses";
import { positionLabel } from "./yachtLabels";
import { logTotals, minutesUnderway } from "./yachtLog";
import { placeLabel } from "./yachtPlaces";
import type { YachtReport } from "./yachtReport";
import { sortWork, type WorkOrder } from "./yachtWork";

const texts = {
  en: {
    kind: "Monthly report",
    voyages: "Voyages",
    care: "Maintenance done",
    due: "Maintenance coming up",
    done: "Defects and work finished",
    open: "Still open",
    money: "Expenses",
    other: "Also in the logbook",
    crew: "Crew",
    day: "Date",
    what: "What",
    where: "Where",
    machine: "Equipment",
    time: "Under way",
    distance: "Distance",
    weather: "Weather",
    who: "Done by",
    state: "State",
    when: "When",
    purpose: "For",
    amount: "Amount",
    total: "Total",
    name: "Name",
    position: "Position",
    none: "Nothing in this month.",
  },
  tr: {
    kind: "Aylık rapor",
    voyages: "Seyirler",
    care: "Yapılan bakımlar",
    due: "Yaklaşan bakımlar",
    done: "Biten arızalar ve işler",
    open: "Açık kalanlar",
    money: "Masraflar",
    other: "Seyir defterindeki diğer kayıtlar",
    crew: "Mürettebat",
    day: "Tarih",
    what: "Ne",
    where: "Nerede",
    machine: "Ekipman",
    time: "Seyirde",
    distance: "Mesafe",
    weather: "Hava",
    who: "Yapan",
    state: "Durum",
    when: "Ne zaman",
    purpose: "Ne için",
    amount: "Tutar",
    total: "Toplam",
    name: "Ad",
    position: "Görev",
    none: "Bu ay kayıt yok.",
  },
} as const;

/** One month of a yacht for whoever owns it. */
export async function downloadReportPdf(
  report: YachtReport,
  language: Language,
) {
  const t = texts[language];
  const { yacht, month, log, expenses } = report;
  const { voyages, distance, minutes, fuel } = logTotals(log);
  const money = (list: typeof expenses) =>
    totalsByCurrency(list)
      .map(({ currency, amount }) => formatMoney(amount, currency, language))
      .join(" + ");
  await saveRecordPdf({
    kind: t.kind,
    name: yacht.name,
    about: [
      formatMonth(month, language),
      distance ? milesText(distance, language) : "",
      fuel ? litresText(fuel, language) : "",
      money(expenses),
    ]
      .filter(Boolean)
      .join(" · "),
    file: `${yacht.name} ${t.kind} ${month}`,
    language,
    blocks: (tools) => {
      const { stack, text } = tools;
      const strong = (words: string) => text(words, styles.strong);
      const both = (first: string, second: string) =>
        stack(strong(first), text(second, styles.small));
      const trips = [...log].reverse().filter(({ kind }) => kind === "voyage");
      const others = [...log].reverse().filter(({ kind }) => kind !== "voyage");
      const today = localDay();
      const work = (list: readonly WorkOrder[], finished: boolean) =>
        list.map((entry) => [
          formatShortDay(finished ? entry.doneAt : entry.createdAt, language),
          both(
            entry.title,
            [
              kindLabels[entry.kind][language],
              entry.priority === "normal"
                ? ""
                : priorityLabels[entry.priority][language],
            ]
              .filter(Boolean)
              .join(" · "),
          ),
          placeLabel(entry.place, language),
          finished ? entry.personName : statusLabels[entry.status][language],
        ]);
      const parts: PdfBlock[][] = [
        section(
          tools,
          voyages > 1
            ? `${t.voyages} · ${durationText(minutes, language)}`
            : t.voyages,
          t.none,
          [
            { label: t.day, share: 1.2 },
            { label: t.what, share: 3 },
            { label: t.distance, share: 1.2 },
            { label: t.time, share: 1.4 },
            { label: t.weather, share: 2.8 },
          ],
          trips.map((entry) => {
            const under = minutesUnderway(entry);
            return [
              formatShortDay(entry.day, language),
              // The arrow of the page is in none of the fonts here.
              both(logTitle(entry, language).replace("→", "–"), entry.details),
              entry.distance ? milesText(entry.distance, language) : "",
              under ? durationText(under, language) : "",
              weatherText(entry, language),
            ];
          }),
        ),
        section(
          tools,
          t.care,
          t.none,
          [
            { label: t.day, share: 1.2 },
            { label: t.what, share: 4 },
            { label: t.machine, share: 2.4 },
            { label: t.who, share: 2 },
          ],
          report.servicesDone.map((entry) => [
            formatShortDay(entry.doneOn, language),
            both(serviceLabel(entry.title, language), entry.details),
            entry.equipment,
            entry.worker,
          ]),
        ),
        section(
          tools,
          t.due,
          "",
          [
            { label: t.what, share: 4 },
            { label: t.machine, share: 2.8 },
            { label: t.when, share: 2.4 },
          ],
          sortServices(report.servicesDue, ({ hours }) => hours, today).map(
            ({ service }) => {
              const state = serviceState(service, service.hours, today);
              const due = dueText(
                service,
                service.hours,
                state,
                language,
                today,
              );
              return [
                strong(serviceLabel(service.title, language)),
                service.equipmentName,
                text(due, state === "late" ? styles.alarm : styles.text),
              ];
            },
          ),
        ),
        section(
          tools,
          t.done,
          t.none,
          [
            { label: t.day, share: 1.2 },
            { label: t.what, share: 4.4 },
            { label: t.where, share: 2 },
            { label: t.who, share: 2 },
          ],
          work(report.workDone, true),
        ),
        section(
          tools,
          t.open,
          "",
          [
            { label: t.day, share: 1.2 },
            { label: t.what, share: 4.4 },
            { label: t.where, share: 2 },
            { label: t.state, share: 2 },
          ],
          work(sortWork(report.workOpen, today), false),
        ),
        section(
          tools,
          t.money,
          t.none,
          [
            { label: t.purpose, share: 3 },
            { label: t.amount, share: 3 },
          ],
          expenses.length
            ? [
                ...expenseCategories.flatMap((category) => {
                  const own = expenses.filter(
                    (expense) => expense.category === category,
                  );
                  return own.length
                    ? [[expenseCategoryLabels[category][language], money(own)]]
                    : [];
                }),
                [strong(t.total), strong(money(expenses))],
              ]
            : [],
        ),
        section(
          tools,
          t.other,
          "",
          [
            { label: t.day, share: 1.2 },
            { label: t.what, share: 8 },
          ],
          others.map((entry) => {
            const title = logTitle(entry, language);
            return [
              formatShortDay(entry.day, language),
              both(title, entry.details === title ? "" : entry.details),
            ];
          }),
        ),
        section(
          tools,
          t.crew,
          "",
          [
            { label: t.name, share: 3 },
            { label: t.position, share: 3 },
          ],
          report.crew.map(({ name, position }) => [
            strong(name),
            positionLabel(position, language),
          ]),
        ),
      ];
      return parts.flat();
    },
  });
}

/** A heading with its table; without rows it says so, or is left out. */
function section(
  tools: PdfTools,
  title: string,
  nothing: string,
  columns: readonly PdfColumn[],
  rows: Parameters<typeof tableBlocks>[2],
): PdfBlock[] {
  if (!rows.length && !nothing) return [];
  const { text } = tools;
  return [
    { gap: 22, leads: true, part: text(title, styles.heading) },
    ...(rows.length
      ? tableBlocks(tools, columns, rows).map((block, index) =>
          index ? block : { ...block, gap: 8 },
        )
      : [{ gap: 4, part: text(nothing, styles.text) }]),
  ];
}
