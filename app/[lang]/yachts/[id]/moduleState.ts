import type { Tone } from "../../../components/ui/Card";
import { checklistDueState } from "../../../lib/checklists";
import type { Language } from "../../../lib/languages";
import type { YachtOverview } from "../../../lib/yachtOverview";
import type { YachtModule } from "./modules";

const copy = {
  en: {
    urgent: (n: number) => `${n} urgent`,
    late: (n: number) => `${n} late`,
    finished: (n: number) => `${n} done`,
    expired: (n: number) => `${n} expired`,
    expiring: (n: number) => `${n} expiring`,
    papers: (n: number) => (n === 1 ? "1 paper" : `${n} papers`),
    invited: (n: number) => `${n} invited`,
    work: (n: number) => (n ? `${n} open` : "Everything is in order"),
    checklists: (n: number) =>
      n ? `${n} open` : "Hand out what has to be done",
    own: (n: number) => (n ? `${n} to do` : "Nothing to do"),
    crew: (n: number) =>
      n ? (n === 1 ? "1 person" : `${n} people`) : "Invite your crew",
    documents: (n: number) =>
      n
        ? n === 1
          ? "1 document"
          : `${n} documents`
        : "Never miss an expiry date",
    shared: (n: number) =>
      n ? (n === 1 ? "1 document" : `${n} documents`) : "Nothing shared yet",
    crewList: "Filled in from your crew",
  },
  tr: {
    urgent: (n: number) => `${n} acil`,
    late: (n: number) => `${n} gecikti`,
    finished: (n: number) => `${n} bitti`,
    expired: (n: number) => `${n} doldu`,
    expiring: (n: number) => `${n} doluyor`,
    papers: (n: number) => `${n} belge`,
    invited: (n: number) => `${n} davetli`,
    work: (n: number) => (n ? `${n} açık` : "Her şey yolunda"),
    checklists: (n: number) => (n ? `${n} açık` : "Yapılacakları verin"),
    own: (n: number) => (n ? `${n} yapılacak` : "Yapılacak yok"),
    crew: (n: number) => (n ? `${n} kişi` : "Ekibinizi davet edin"),
    documents: (n: number) => (n ? `${n} belge` : "Bitiş tarihini kaçırmayın"),
    shared: (n: number) => (n ? `${n} belge` : "Henüz paylaşılan yok"),
    crewList: "Ekibinizden doldurulur",
  },
} as const;

type ModuleState = { text: string; waits?: string; tone?: Tone };

/** What there is in a part of the yacht, and the first thing that waits. */
export function moduleState(
  name: YachtModule,
  { mine, summary }: YachtOverview,
  language: Language,
): ModuleState {
  const c = copy[language];
  const { captain } = summary;
  /** The first of these that there is says it for all of them. */
  const first = (
    text: string,
    ...waiting: Array<[count: number, waits: string, tone: Tone]>
  ): ModuleState => {
    const [, waits, tone] = waiting.find(([count]) => count > 0) || [];
    return { text, waits, tone };
  };
  switch (name) {
    case "work":
      return first(
        c.work(summary.openWork),
        [summary.urgentWork, c.urgent(summary.urgentWork), "danger"],
        [summary.lateWork, c.late(summary.lateWork), "danger"],
      );
    case "checklists": {
      if (captain) {
        return first(
          c.checklists(captain.openChecklists),
          [captain.lateChecklists, c.late(captain.lateChecklists), "danger"],
          [
            captain.finishedChecklists,
            c.finished(captain.finishedChecklists),
            "success",
          ],
        );
      }
      const late = mine.checklists.filter(
        ({ dueDate }) =>
          checklistDueState({ completed: false, dueDate }) === "late",
      ).length;
      return first(c.own(mine.checklists.length), [
        late,
        c.late(late),
        "danger",
      ]);
    }
    case "crew": {
      const {
        crewWithExpiredPapers: expired = 0,
        crewWithExpiringPapers: expiring = 0,
        waitingInvitations: invited = 0,
      } = captain || {};
      return first(
        c.crew(summary.crew),
        [expired, c.papers(expired), "danger"],
        [expiring, c.papers(expiring), "warning"],
        [invited, c.invited(invited), "info"],
      );
    }
    case "documents":
      return captain
        ? first(
            c.documents(summary.documents),
            [
              captain.expiredDocuments,
              c.expired(captain.expiredDocuments),
              "danger",
            ],
            [
              captain.expiringDocuments,
              c.expiring(captain.expiringDocuments),
              "warning",
            ],
          )
        : { text: c.shared(summary.documents) };
    case "crewList":
      return { text: c.crewList };
    default:
      return { text: "" };
  }
}
