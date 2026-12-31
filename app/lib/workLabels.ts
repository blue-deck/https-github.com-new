import type { Language } from "./languages";
import type { WorkKind, WorkPriority, WorkStatus } from "./yachtWork";

type Words = Record<Language, string>;

export const kindLabels: Record<WorkKind, Words> = {
  defect: { en: "Defect", tr: "Arıza" },
  work: { en: "Work", tr: "İş" },
};

export const priorityLabels: Record<WorkPriority, Words> = {
  normal: { en: "Normal", tr: "Normal" },
  high: { en: "Important", tr: "Önemli" },
  urgent: { en: "Urgent", tr: "Acil" },
};

export const statusLabels: Record<WorkStatus, Words> = {
  open: { en: "Open", tr: "Açık" },
  doing: { en: "In progress", tr: "Yapılıyor" },
  waiting: { en: "Waiting", tr: "Bekliyor" },
  done: { en: "Done", tr: "Bitti" },
};
