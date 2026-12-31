import type { Tone } from "../../../components/ui/Card";
import { checklistDueState } from "../../../lib/checklists";
import type { Language } from "../../../lib/languages";
import { formatNumber } from "../../../lib/numbers";
import type { YachtOverview } from "../../../lib/yachtOverview";
import type { YachtModule } from "./modules";

const copy = {
  en: {
    urgent: (n: number) => `${n} urgent`,
    soon: (n: number) => `${n} soon`,
    toBuy: (n: number) => `${n} to buy`,
    broken: (n: number) => (n === 1 ? "1 rule" : `${n} rules`),
    missing: (n: number) => `${n} missing`,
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
    report: "One PDF for the owner",
    maintenance: (n: number) =>
      n
        ? n === 1
          ? "1 service planned"
          : `${n} services planned`
        : "Never miss a service",
    stock: (n: number) =>
      n ? (n === 1 ? "1 item" : `${n} items`) : "What is on board",
    log: (n: number, miles: string) =>
      n
        ? miles
          ? `${miles} nm this month`
          : n === 1
            ? "1 entry this month"
            : `${n} entries this month`
        : "Voyages, fuel, drills",
    expenses: "Receipts, month by month",
    rest: "Work and rest, day by day",
  },
  tr: {
    urgent: (n: number) => `${n} acil`,
    soon: (n: number) => `${n} yaklaştı`,
    toBuy: (n: number) => `${n} alınacak`,
    broken: (n: number) => `${n} ihlal`,
    missing: (n: number) => `${n} eksik`,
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
    report: "Yat sahibine tek PDF",
    maintenance: (n: number) =>
      n ? `${n} bakım planlı` : "Hiçbir bakımı kaçırmayın",
    stock: (n: number) => (n ? `${n} kalem` : "Yatta ne var, ne eksik"),
    log: (n: number, miles: string) =>
      n
        ? miles
          ? `Bu ay ${miles} mil`
          : `Bu ay ${n} kayıt`
        : "Seyir, yakıt, tatbikat",
    expenses: "Fişler, ay ay",
    rest: "Çalışma ve dinlenme, gün gün",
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
    case "maintenance": {
      const { services, late, soon } = summary.maintenance;
      return first(
        c.maintenance(services),
        [late, c.late(late), "danger"],
        [soon, c.soon(soon), "warning"],
      );
    }
    case "logbook": {
      const { entries, distance } = summary.log;
      return {
        text: c.log(entries, distance ? formatNumber(distance, language) : ""),
      };
    }
    case "inventory": {
      const { items, missing, expired } = summary.stock;
      return first(
        c.stock(items),
        [expired, c.expired(expired), "danger"],
        [missing, c.toBuy(missing), "warning"],
      );
    }
    case "expenses":
      return { text: c.expenses };
    case "rest": {
      const { broken, missing } = summary.rest;
      return first(
        c.rest,
        [broken, c.broken(broken), "danger"],
        [missing, c.missing(missing), "warning"],
      );
    }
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
    case "report":
      return { text: c.report };
    case "crewList":
      return { text: c.crewList };
    default:
      return { text: "" };
  }
}
