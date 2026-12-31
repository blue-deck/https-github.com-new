import { localDay } from "./checklists";
import { formatDay } from "./dates";
import type { Language } from "./languages";
import { pictureOf } from "./pdfPictures";
import {
  recordStyles as styles,
  saveRecordPdf,
  tableBlocks,
} from "./recordPdf";
import { kindLabels, priorityLabels, statusLabels } from "./workLabels";
import { departmentLabel } from "./yachtLabels";
import { placeLabel } from "./yachtPlaces";
import { isWorkLate, type WorkOrder } from "./yachtWork";

const texts = {
  en: {
    kind: "Defects and work",
    file: "work list",
    entries: (count: number) => (count === 1 ? "1 entry" : `${count} entries`),
    number: "No.",
    what: "What",
    where: "Where",
    state: "State",
    person: "Who",
    due: "By",
    late: "Late",
  },
  tr: {
    kind: "Arızalar ve işler",
    file: "iş listesi",
    entries: (count: number) => `${count} kayıt`,
    number: "No",
    what: "Ne",
    where: "Nerede",
    state: "Durum",
    person: "Kim",
    due: "Son gün",
    late: "Gecikti",
  },
} as const;

const photo = { width: 62, height: 46.5 };

/** The list as a shipyard or an owner needs it, with a photo of each entry. */
export async function downloadWorkPdf(
  yachtName: string,
  work: readonly WorkOrder[],
  language: Language,
) {
  const t = texts[language];
  const pictures = await Promise.all(
    work.map((entry) => pictureOf(entry.photo, 248, 186)),
  );
  await saveRecordPdf({
    kind: t.kind,
    name: yachtName,
    about: `${formatDay(localDay(), language)} · ${t.entries(work.length)}`,
    file: `${yachtName} ${t.file}`,
    language,
    blocks: (tools) => {
      const { stack, text, withPicture } = tools;
      return tableBlocks(
        tools,
        [
          { label: t.number, share: 0.5 },
          { label: t.what, share: 4.6 },
          { label: t.where, share: 1.8 },
          { label: t.state, share: 1.4 },
          { label: t.person, share: 1.8 },
        ],
        work.map((entry, index) => [
          text(String(entry.number), styles.strong),
          withPicture(
            pictures[index],
            photo,
            stack(
              text(entry.title, styles.strong),
              text(
                [
                  kindLabels[entry.kind][language],
                  departmentLabel(entry.department, language),
                ]
                  .filter(Boolean)
                  .join(" · "),
                styles.small,
              ),
            ),
          ),
          placeLabel(entry.place, language),
          stack(
            text(
              entry.priority === "normal"
                ? ""
                : priorityLabels[entry.priority][language],
              entry.priority === "urgent" ? styles.alarm : styles.strong,
            ),
            text(statusLabels[entry.status][language], styles.text),
          ),
          stack(
            text(entry.personName, styles.text),
            text(
              entry.dueDate
                ? `${isWorkLate(entry) ? t.late : t.due}: ${formatDay(entry.dueDate, language)}`
                : "",
              isWorkLate(entry) ? styles.alarm : styles.small,
            ),
          ),
        ]),
      );
    },
  });
}
