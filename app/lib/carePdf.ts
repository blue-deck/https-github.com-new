import {
  equipmentKindLabels,
  hoursText,
  intervalText,
  serviceLabel,
} from "./careTexts";
import { localDay } from "./checklists";
import { formatDay } from "./dates";
import type { Language } from "./languages";
import {
  recordStyles as styles,
  saveRecordPdf,
  tableBlocks,
} from "./recordPdf";
import type { EquipmentPageData } from "./yachtCare";
import { placeLabel } from "./yachtPlaces";

const texts = {
  en: {
    kind: "Maintenance history",
    file: "maintenance",
    plan: "Service plan",
    what: "Service",
    how: "How often",
    last: "Last done",
    next: "Next",
    done: "What was done",
    day: "Date",
    hours: "Hours",
    who: "Done by",
  },
  tr: {
    kind: "Bakım geçmişi",
    file: "bakım",
    plan: "Bakım planı",
    what: "Bakım",
    how: "Ne sıklıkta",
    last: "En son",
    next: "Sıradaki",
    done: "Yapılanlar",
    day: "Tarih",
    hours: "Saat",
    who: "Yapan",
  },
} as const;

/** Everything about one machine, for a workshop, a buyer or a surveyor. */
export async function downloadCarePdf(
  { yacht, equipment, services, records }: EquipmentPageData,
  language: Language,
) {
  const t = texts[language];
  const both = (day: string | null, hours: number | null) =>
    [formatDay(day, language), hours === null ? "" : hoursText(hours, language)]
      .filter(Boolean)
      .join("\n");
  const about = [
    equipmentKindLabels[equipment.kind][language],
    [equipment.maker, equipment.model].filter(Boolean).join(" "),
    equipment.serialNumber && `S/N ${equipment.serialNumber}`,
    placeLabel(equipment.place, language),
    equipment.hours === null ? "" : hoursText(equipment.hours, language),
    formatDay(localDay(), language),
  ];
  await saveRecordPdf({
    kind: `${t.kind} · ${yacht.name}`,
    name: equipment.name,
    about: about.filter(Boolean).join(" · "),
    file: `${yacht.name} ${equipment.name} ${t.file}`,
    language,
    blocks: (tools) => {
      const { stack, text } = tools;
      return [
        ...(services.length
          ? [
              { gap: 0, leads: true, part: text(t.plan, styles.heading) },
              ...tableBlocks(
                tools,
                [
                  { label: t.what, share: 3 },
                  { label: t.how, share: 2.2 },
                  { label: t.last, share: 1.6 },
                  { label: t.next, share: 1.6 },
                ],
                services.map((service) => [
                  text(serviceLabel(service.title, language), styles.strong),
                  intervalText(service, language),
                  both(service.lastDoneOn, service.lastDoneHours),
                  both(service.nextDueOn, service.nextDueHours),
                ]),
              ).map((block, index) => (index ? block : { ...block, gap: 8 })),
            ]
          : []),
        { gap: 20, leads: true, part: text(t.done, styles.heading) },
        ...tableBlocks(
          tools,
          [
            { label: t.day, share: 1.4 },
            { label: t.what, share: 4.6 },
            { label: t.hours, share: 1.2 },
            { label: t.who, share: 1.8 },
          ],
          records.map((record) => [
            formatDay(record.doneOn, language),
            stack(
              text(serviceLabel(record.title, language), styles.strong),
              text(record.details, styles.small),
            ),
            record.hours === null ? "" : hoursText(record.hours, language),
            record.worker || record.createdBy,
          ]),
        ).map((block, index) => (index ? block : { ...block, gap: 8 })),
      ];
    },
  });
}
