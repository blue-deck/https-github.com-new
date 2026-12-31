import {
  BookOpen,
  Camera,
  FileText,
  Info,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  LockKeyhole,
  MessageCircle,
  Settings,
  ShieldCheck,
  Ship,
  ShipWheel,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { AccountCapabilities } from "../../lib/accountCapabilities";

type Area = {
  href: string;
  icon: LucideIcon;
  en: string;
  tr: string;
};

/** What every part of BlueDeck is called, and where it is. */
export const areas = {
  features: {
    href: "/features",
    icon: LayoutGrid,
    en: "Features",
    tr: "Özellikler",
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
  cv: { href: "/profile/cv", icon: FileText, en: "My CV", tr: "CV’m" },
  photos: {
    href: "/profile/photos",
    icon: Camera,
    en: "My photos",
    tr: "Fotoğraflarım",
  },
  yachts: { href: "/yachts", icon: ShipWheel, en: "My yachts", tr: "Yatlarım" },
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
    ...(capabilities?.canManageYachts ? (["yachts"] as const) : []),
    ...(capabilities?.worksOnBoard ? (["deck", "profile", "cv"] as const) : []),
    "messages",
    ...(isAdmin ? (["administration"] as const) : []),
  ];
}

/** The four places at the bottom of a phone; empty while nobody knows yet. */
export function memberTabs(
  capabilities: AccountCapabilities | null,
): Array<AreaName | null> {
  const [own, about] = !capabilities
    ? [null, null]
    : ([
        capabilities.canManageYachts ? "yachts" : "deck",
        capabilities.worksOnBoard ? "profile" : "settings",
      ] as const);
  return ["dashboard", own, "messages", about];
}

/** True on the page of an area and below it, unless that is its own area. */
export function isCurrent(pathname: string, area: AreaName) {
  const { href } = areas[area];
  if (pathname === href) return true;
  return (
    pathname.startsWith(`${href}/`) &&
    !Object.values(areas).some(
      (other) =>
        other.href.length > href.length &&
        (pathname === other.href || pathname.startsWith(`${other.href}/`)),
    )
  );
}
