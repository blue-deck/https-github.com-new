import type { ChecklistRecord } from "./checklists";
import { localDay } from "./checklists";
import { formatMonth } from "./dates";
import type { Language } from "./languages";
import { departmentLabel } from "./yachtLabels";

const texts = {
  en: {
    title: "Checklists",
    file: "checklists",
    repeats: {
      daily: "Every day",
      weekly: "Every week",
      monthly: "Every month",
    },
  },
  tr: {
    title: "Kontrol listeleri",
    file: "kontrol-listeleri",
    repeats: { daily: "Her gün", weekly: "Her hafta", monthly: "Her ay" },
  },
} as const;

/**
 * Saves checklists with their tasks and photos as one PDF: one of them, or
 * those of a month (YYYY-MM).
 */
export async function downloadChecklistsPdf(
  checklists: ChecklistRecord[],
  language: Language,
  month = "",
) {
  // The PDF tools are large, so they only load when somebody needs them.
  const { downloadChecklistPdfDocument } = await import("./operationsPdf");
  const t = texts[language];
  const single = !month && checklists.length === 1 ? checklists[0] : null;
  const yachtNames = [
    ...new Set(checklists.map((checklist) => checklist.yachtName)),
  ].filter(Boolean);
  await downloadChecklistPdfDocument(
    checklists.map((checklist) => ({
      title: checklist.title,
      yachtName: yachtNames.length > 1 ? checklist.yachtName : "",
      assignedCrew: checklist.assigneeName,
      sender: checklist.senderName,
      department: departmentLabel(checklist.department, language),
      frequency:
        checklist.frequency === "one-time"
          ? ""
          : t.repeats[checklist.frequency],
      createdAt: checklist.createdAt,
      completedAt: checklist.completedAt || "",
      dueDate: checklist.dueDate || "",
      captainNote: checklist.captainNote,
      tasks: checklist.tasks.map((task) => ({
        title: task.text,
        completed: task.completed,
        completedBy: task.completedByName || "",
        completedAt: task.completedAt || "",
        beforePhoto: task.beforePhoto,
        afterPhoto: task.afterPhoto,
      })),
    })),
    {
      language,
      title: single
        ? single.title
        : [t.title, formatMonth(month, language)].filter(Boolean).join(" · "),
      subtitle: yachtNames.join(", "),
      fileName: `${fileNamePart(yachtNames.length === 1 ? yachtNames[0] : "")}-${
        single ? fileNamePart(single.title) : t.file
      }-${month || localDay()}.pdf`,
    },
  );
}

/** Letters every computer can store in a file name. */
export function fileNamePart(value: string) {
  return (
    value
      .replace(/ı/g, "i")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .toLowerCase() || "bluedeck"
  );
}
