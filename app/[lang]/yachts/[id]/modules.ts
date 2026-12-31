import {
  ClipboardCheck,
  FileText,
  FolderOpen,
  LayoutGrid,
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
  checklists: {
    path: "/checklists",
    icon: ClipboardCheck,
    en: "Checklists",
    tr: "Kontrol listeleri",
  },
  crew: { path: "/crew", icon: Users, en: "Crew", tr: "Mürettebat" },
  documents: {
    path: "/documents",
    icon: FolderOpen,
    en: "Documents",
    tr: "Belgeler",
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
  return [
    "overview",
    "work",
    "checklists",
    "crew",
    "documents",
    ...(place === "captain" ? (["crewList"] as const) : []),
  ];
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
