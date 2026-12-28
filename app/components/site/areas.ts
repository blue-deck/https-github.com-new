import {
  BookOpen,
  BriefcaseBusiness,
  Camera,
  ClipboardCheck,
  Handshake,
  Info,
  LayoutDashboard,
  LifeBuoy,
  LockKeyhole,
  Megaphone,
  MessageCircle,
  Settings,
  ShieldCheck,
  Ship,
  ShipWheel,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { AccountCapabilities } from "../../lib/accountCapabilities";

type Area = {
  href: string;
  icon: LucideIcon;
  en: string;
  tr: string;
  /** For the narrow places at the bottom of a phone. */
  short?: { en: string; tr: string };
};

/** What every part of BlueDeck is called, and where it is. */
export const areas = {
  jobs: {
    href: "/jobs",
    icon: BriefcaseBusiness,
    en: "Find jobs",
    tr: "İş Bul",
    short: { en: "Jobs", tr: "İş Bul" },
  },
  crew: {
    href: "/find-crew",
    icon: UsersRound,
    en: "Find crew",
    tr: "Mürettebat Bul",
    short: { en: "Crew", tr: "Mürettebat" },
  },
  yachtOs: {
    href: "/yacht-os",
    icon: ShipWheel,
    en: "Yacht-OS",
    tr: "Yacht-OS",
  },
  blog: { href: "/blog", icon: BookOpen, en: "Blog", tr: "Blog" },
  about: { href: "/about", icon: Info, en: "About", tr: "Hakkımızda" },
  trust: {
    href: "/trust",
    icon: LockKeyhole,
    en: "Trust and privacy",
    tr: "Güven ve gizlilik",
  },
  support: { href: "/support", icon: LifeBuoy, en: "Support", tr: "Destek" },
  dashboard: {
    href: "/dashboard",
    icon: LayoutDashboard,
    en: "Dashboard",
    tr: "Panel",
  },
  messages: {
    href: "/messages",
    icon: MessageCircle,
    en: "Messages",
    tr: "Mesajlar",
  },
  deck: { href: "/crew/tasks", icon: Ship, en: "My Deck", tr: "Güvertem" },
  profile: {
    href: "/profile",
    icon: UserRound,
    en: "My profile",
    tr: "Profilim",
  },
  photos: {
    href: "/my-blue",
    icon: Camera,
    en: "My photos",
    tr: "Fotoğraflarım",
  },
  applications: {
    href: "/portal/applications",
    icon: ClipboardCheck,
    en: "My applications",
    tr: "Başvurularım",
  },
  team: {
    href: "/portal/team",
    icon: Handshake,
    en: "Couple or team",
    tr: "Çift veya ekip",
  },
  yachts: { href: "/yachts", icon: ShipWheel, en: "My yachts", tr: "Yatlarım" },
  jobPosts: {
    href: "/hiring",
    icon: Megaphone,
    en: "My job posts",
    tr: "İlanlarım",
    short: { en: "Job posts", tr: "İlanlarım" },
  },
  administration: {
    href: "/admin",
    icon: ShieldCheck,
    en: "Administration",
    tr: "Yönetim",
  },
  settings: {
    href: "/settings",
    icon: Settings,
    en: "Settings",
    tr: "Ayarlar",
  },
} as const satisfies Record<string, Area>;

export type AreaName = keyof typeof areas;

/** Everything an account can do, in the order of the dashboard and the menu. */
export function memberAreas(
  capabilities: AccountCapabilities | null,
  isAdmin: boolean,
): AreaName[] {
  return [
    "dashboard",
    // Also while posting is paused: the posts and applications are there.
    ...(capabilities?.canManageYachts ? (["yachts", "jobPosts"] as const) : []),
    ...(capabilities?.canUseCrewWorkspace
      ? (["deck", "profile", "photos"] as const)
      : []),
    ...(capabilities?.canApplyToJobs
      ? (["applications", "team"] as const)
      : []),
    "messages",
    ...(isAdmin ? (["administration"] as const) : []),
  ];
}

/** The five places at the bottom of a phone; empty while nobody knows yet. */
export function memberTabs(
  capabilities: AccountCapabilities | null,
): Array<AreaName | null> {
  return [
    "dashboard",
    ...(!capabilities
      ? [null, null, null]
      : capabilities.canManageYachts
        ? (["yachts", "jobPosts", "crew"] as const)
        : (["jobs", "deck", "profile"] as const)),
    "messages",
  ];
}

export function isCurrent(pathname: string, area: AreaName) {
  const { href } = areas[area];
  return pathname === href || pathname.startsWith(`${href}/`);
}
