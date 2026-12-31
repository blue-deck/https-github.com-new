import {
  BedDouble,
  ChartNoAxesColumn,
  ClipboardCheck,
  Cog,
  Compass,
  FileText,
  FolderOpen,
  LayoutGrid,
  Package,
  ReceiptText,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { YachtOverview } from "../../../lib/yachtOverview";
import type { YachtPlace } from "../../../lib/yachtWorkspace";
import type { Tone } from "../../../components/ui/Card";

type Module = {
  /** Below the address of the yacht. */
  path: string;
  icon: LucideIcon;
  en: string;
  tr: string;
};

/** The parts of a yacht, and what each of them is called. */
export const yachtModules = {
  overview: { path: "", icon: LayoutGrid, en: "Overview", tr: "Genel bakış" },
  work: {
    path: "/work",
    icon: Wrench,
    en: "Defects and work",
    tr: "Arızalar ve işler",
  },
  maintenance: {
    path: "/maintenance",
    icon: Cog,
    en: "Maintenance",
    tr: "Bakım",
  },
  checklists: {
    path: "/checklists",
    icon: ClipboardCheck,
    en: "Checklists",
    tr: "Kontrol listeleri",
  },
  logbook: {
    path: "/logbook",
    icon: Compass,
    en: "Logbook",
    tr: "Seyir defteri",
  },
  inventory: {
    path: "/inventory",
    icon: Package,
    en: "Inventory",
    tr: "Envanter",
  },
  expenses: {
    path: "/expenses",
    icon: ReceiptText,
    en: "Expenses",
    tr: "Masraflar",
  },
  rest: {
    path: "/rest",
    icon: BedDouble,
    en: "Hours of rest",
    tr: "Dinlenme saatleri",
  },
  crew: { path: "/crew", icon: Users, en: "Crew", tr: "Mürettebat" },
  documents: {
    path: "/documents",
    icon: FolderOpen,
    en: "Documents",
    tr: "Belgeler",
  },
  report: {
    path: "/report",
    icon: ChartNoAxesColumn,
    en: "Monthly report",
    tr: "Aylık rapor",
  },
  crewList: {
    path: "/imo-crew-list",
    icon: FileText,
    en: "IMO crew list",
    tr: "IMO mürettebat listesi",
  },
} as const satisfies Record<string, Module>;

export type YachtModule = keyof typeof yachtModules;

/** Every part this member can open, in the order of the menu. */
export function modulesFor(place: YachtPlace): YachtModule[] {
  const names = Object.keys(yachtModules) as YachtModule[];
  // The crew list holds the papers of everybody, the report every expense.
  return place === "captain"
    ? names
    : names.filter((name) => name !== "crewList" && name !== "report");
}

/** How much is open in a part, and whether that is urgent. */
export function moduleCount(
  name: YachtModule,
  { mine, summary }: YachtOverview,
): { count: number; tone: Tone } | null {
  const { captain } = summary;
  switch (name) {
    case "work":
      return {
        count: summary.openWork,
        tone: summary.urgentWork || summary.lateWork ? "danger" : "info",
      };
    case "maintenance":
      return {
        count: summary.maintenance.late || summary.maintenance.soon,
        tone: summary.maintenance.late ? "danger" : "info",
      };
    case "inventory":
      return { count: summary.stock.missing, tone: "info" };
    case "rest":
      return { count: summary.rest.broken, tone: "danger" };
    case "checklists":
      return captain
        ? {
            count: captain.openChecklists,
            tone: captain.lateChecklists ? "danger" : "info",
          }
        : { count: mine.checklists.length, tone: "info" };
    case "documents":
      return captain
        ? { count: captain.expiredDocuments, tone: "danger" }
        : null;
    default:
      return null;
  }
}
