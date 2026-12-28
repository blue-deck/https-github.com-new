import type { FinishedChecklist } from "./checklists";
import type { CrewWorkspace } from "./crewWorkspace";
import type { Language } from "./languages";
import { positionLabel } from "./yachtLabels";

export type CrewLogEntry = {
  id: string;
  kind: "joined" | "left" | "received" | "completed";
  /** A moment, or a calendar day (YYYY-MM-DD) when the time is not known. */
  date: string;
  title: string;
  detail: string;
};

const titles: Record<CrewLogEntry["kind"], Record<Language, string>> = {
  joined: { en: "Joined the yacht", tr: "Yata katıldı" },
  left: { en: "Left the yacht", tr: "Yattan ayrıldı" },
  received: { en: "Checklist received", tr: "Kontrol listesi alındı" },
  completed: { en: "Checklist completed", tr: "Kontrol listesi tamamlandı" },
};

/** The crew member's time on board as a dated record, newest first. */
export function crewLog(
  workspace: Pick<CrewWorkspace, "yachts" | "pastYachts"> & {
    /** Open and finished ones. */
    checklists: FinishedChecklist[];
  },
  language: Language,
): CrewLogEntry[] {
  const entry = (
    kind: CrewLogEntry["kind"],
    id: string,
    date: string | null,
    detail: string[],
  ): CrewLogEntry[] =>
    date
      ? [
          {
            id: `${kind}-${id}-${date}`,
            kind,
            date,
            title: titles[kind][language],
            detail: detail.filter(Boolean).join(" · "),
          },
        ]
      : [];

  return [
    ...workspace.yachts.flatMap((yacht) =>
      entry("joined", yacht.yachtId, yacht.since, [
        yacht.name,
        positionLabel(yacht.position, language),
      ]),
    ),
    ...workspace.pastYachts.flatMap((yacht) => {
      const detail = [yacht.name, positionLabel(yacht.position, language)];
      return [
        ...entry("joined", yacht.yachtId, yacht.since, detail),
        ...entry("left", yacht.yachtId, yacht.until, detail),
      ];
    }),
    ...workspace.checklists.flatMap((checklist) => {
      const detail = [checklist.title, checklist.yachtName];
      return [
        ...entry("received", checklist.id, checklist.createdAt, detail),
        ...entry("completed", checklist.id, checklist.completedAt, detail),
      ];
    }),
  ].sort((first, second) => second.date.localeCompare(first.date));
}
