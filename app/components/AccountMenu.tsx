"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  BriefcaseBusiness,
  Camera,
  ClipboardCheck,
  Languages,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  ShieldCheck,
  Ship,
  UserRound,
  X,
} from "lucide-react";
import { useAccountAccess } from "../lib/accountAccess";
import { accountType } from "../lib/accountTypes";
import { languages } from "../lib/i18n";
import { useMemberData } from "../lib/memberApi";
import { unreadAddress, type UnreadOverview } from "../lib/notifications";
import { holdPageScroll } from "../lib/pageScroll";
import { endWebBrowserSession } from "../lib/webBrowserSession";
import { useLanguage } from "./LanguageProvider";
import { NotificationBell } from "./NotificationBell";
import { PersonPhoto } from "./PersonPhoto";

function isRouteActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AccountMenu({
  userId,
  onOpen,
}: {
  userId: string;
  onOpen: () => void;
}) {
  const pathname = usePathname() || "/dashboard";
  const { language, setLanguage, t } = useLanguage();
  const { person, capabilities } = useAccountAccess();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const menuHeadingId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const breakpoint = window.matchMedia("(max-width: 959px)");
    const closeMenu = () => setMenuOpen(false);
    breakpoint.addEventListener("change", closeMenu);
    return () => breakpoint.removeEventListener("change", closeMenu);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const letPageScroll = holdPageScroll();
    const focusFrame = window.requestAnimationFrame(() =>
      closeButtonRef.current?.focus(),
    );

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        window.setTimeout(() => menuButtonRef.current?.focus(), 0);
        return;
      }

      if (event.key !== "Tab" || !menuPanelRef.current) return;

      const focusableElements = Array.from(
        menuPanelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      if (!focusableElements.length) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (
        event.shiftKey &&
        (activeElement === firstElement ||
          !menuPanelRef.current.contains(activeElement))
      ) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      letPageScroll();
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const unread =
    useMemberData<UnreadOverview>(unreadAddress).data?.conversations || 0;
  const unreadLabel =
    language === "tr" ? `${unread} yeni mesaj` : `${unread} new`;

  const displayName =
    person?.name || person?.email || t("topbar.accountFallback");
  const navigationItems = [
    { href: "/dashboard", label: t("topbar.dashboard"), icon: LayoutDashboard },
    {
      href: "/messages",
      label: language === "tr" ? "Mesajlar" : "Messages",
      icon: MessageCircle,
      badge: unread,
    },
    ...(capabilities?.canUseCrewWorkspace
      ? [
          { href: "/profile", label: t("topbar.myProfile"), icon: UserRound },
          { href: "/my-blue", label: t("topbar.myPhotos"), icon: Camera },
          { href: "/crew/tasks", label: t("topbar.myDeck"), icon: Ship },
        ]
      : []),
    ...(capabilities?.canApplyToJobs
      ? [
          {
            href: "/portal/applications",
            label: language === "tr" ? "Başvurularım" : "My applications",
            icon: ClipboardCheck,
          },
        ]
      : []),
    // Also while posting is paused: the posts and applications are there.
    ...(capabilities?.canManageYachts
      ? [
          {
            href: "/hiring",
            label: t("topbar.hiring"),
            icon: BriefcaseBusiness,
          },
          { href: "/yachts", label: t("topbar.captainWorkspace"), icon: Ship },
        ]
      : []),
    ...(person?.isAdmin
      ? [
          {
            href: "/admin",
            label: t("topbar.administration"),
            icon: ShieldCheck,
          },
        ]
      : []),
    { href: "/settings", label: t("topbar.settings"), icon: Settings },
    { href: "/support", label: t("nav.support"), icon: LifeBuoy },
  ];

  async function logout() {
    const ended = await endWebBrowserSession("manual");
    if (ended) window.location.replace("/login");
    else window.location.reload();
  }

  return (
    <>
      <NotificationBell userId={userId} />
      <button
        ref={menuButtonRef}
        type="button"
        aria-label={menuOpen ? t("topbar.closeMenu") : t("topbar.openMenu")}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        onClick={() => {
          onOpen();
          setMenuOpen((current) => !current);
        }}
        className="bd-focus bd-site-account-trigger"
      >
        <Menu className="bd-site-account-menu-icon" aria-hidden />
        <span className="bd-site-account-avatar" aria-hidden>
          <PersonPhoto person={person} />
        </span>
      </button>
      {menuOpen
        ? createPortal(
            <>
              <div
                aria-hidden="true"
                className="bd-account-menu-backdrop fixed inset-0 z-[70] bg-[#020817]/48 backdrop-blur-[2px]"
                onPointerDown={() => {
                  setMenuOpen(false);
                  window.setTimeout(() => menuButtonRef.current?.focus(), 0);
                }}
              />

              <aside
                ref={menuPanelRef}
                id={menuId}
                role="dialog"
                aria-modal="true"
                aria-labelledby={menuHeadingId}
                className="bd-account-menu-panel fixed inset-y-0 right-0 z-[80] flex w-[min(23rem,100vw)] flex-col overflow-hidden border-l border-slate-200 bg-[#f8fafc] text-[#071f3c] shadow-[-24px_0_70px_rgba(2,8,23,0.24)]"
              >
                <div className="bd-brand-rule h-1 shrink-0" />

                <div className="bd-account-drawer-header bd-filter-panel shrink-0 border-b border-slate-200 bg-white px-5 pb-5 pt-5">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-700">
                      {t("topbar.account")}
                    </p>
                    <button
                      ref={closeButtonRef}
                      type="button"
                      aria-label={t("topbar.closeMenu")}
                      onClick={() => {
                        setMenuOpen(false);
                        window.setTimeout(
                          () => menuButtonRef.current?.focus(),
                          0,
                        );
                      }}
                      className="bd-focus inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-cyan-300 hover:text-[#071f3c]"
                    >
                      <X className="h-5 w-5" aria-hidden />
                    </button>
                  </div>

                  <div className="mt-4 flex items-center gap-3.5">
                    <div
                      aria-hidden="true"
                      className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[#eef5f9] text-[#0a5465]"
                    >
                      <PersonPhoto person={person} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h2
                        id={menuHeadingId}
                        data-i18n-ignore
                        className="truncate text-base font-black tracking-[-0.015em] text-[#071f3c]"
                      >
                        {displayName}
                      </h2>
                      <p className="mt-1 truncate text-xs font-bold text-cyan-800">
                        {capabilities
                          ? accountType(capabilities.role, language).name
                          : t("topbar.account")}
                      </p>
                      <p
                        data-i18n-ignore
                        className="mt-1 truncate text-xs font-medium text-slate-500"
                      >
                        {person?.email}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bd-account-menu-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5">
                  <div className="px-2 pb-3">
                    <p className="text-[10px] font-black uppercase tracking-[0.16em] text-cyan-700">
                      {t("topbar.allAreas")}
                    </p>
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {t("topbar.menuSubtitle")}
                    </p>
                  </div>

                  <nav
                    aria-label={t("topbar.navigation")}
                    className="grid gap-1"
                  >
                    {navigationItems.map((item) => {
                      const Icon = item.icon;
                      const active = isRouteActive(pathname, item.href);

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          onClick={() => setMenuOpen(false)}
                          className={`bd-focus bd-account-menu-link flex min-h-12 items-center gap-3 rounded-lg border-l-2 px-3 py-2 text-sm font-extrabold transition ${
                            active
                              ? "border-cyan-500 bg-cyan-50 text-[#071f3c]"
                              : "border-transparent text-[#26455f] hover:border-cyan-200 hover:bg-white hover:text-[#071f3c]"
                          }`}
                        >
                          <Icon
                            className={`h-[18px] w-[18px] shrink-0 ${active ? "text-cyan-700" : "text-slate-500"}`}
                            aria-hidden
                          />
                          <span
                            data-i18n-ignore
                            className="min-w-0 flex-1 truncate"
                          >
                            {item.label}
                          </span>
                          {"badge" in item && item.badge ? (
                            <span
                              data-i18n-ignore
                              className="rounded-full bg-cyan-700 px-2 py-0.5 text-xs font-bold text-white"
                              aria-label={unreadLabel}
                            >
                              {item.badge}
                            </span>
                          ) : null}
                        </Link>
                      );
                    })}
                  </nav>
                </div>

                <div className="bd-account-drawer-footer shrink-0 border-t border-slate-200 bg-white px-4 pb-4 pt-3">
                  <div className="flex min-h-12 items-center justify-between gap-3 px-2">
                    <div className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-[#26455f]">
                      <Languages
                        className="h-4 w-4 shrink-0 text-cyan-700"
                        aria-hidden
                      />
                      <span>{t("topbar.language")}</span>
                    </div>
                    <div
                      data-i18n-ignore
                      role="group"
                      aria-label={t("topbar.language")}
                      className="flex gap-1"
                    >
                      {languages.map((item) => (
                        <button
                          key={item.code}
                          type="button"
                          aria-pressed={language === item.code}
                          aria-label={item.name}
                          onClick={() => setLanguage(item.code)}
                          className={`bd-focus inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black transition ${
                            language === item.code
                              ? "bg-[#082643] text-white"
                              : "text-slate-600 hover:bg-slate-100 hover:text-[#071f3c]"
                          }`}
                        >
                          <span aria-hidden>{item.flag}</span>
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="bd-focus mt-1 flex min-h-12 w-full items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-sm font-black text-rose-600 transition hover:border-rose-100 hover:bg-rose-50"
                  >
                    <LogOut className="h-[18px] w-[18px]" aria-hidden />
                    <span className="flex-1 text-left">
                      {t("topbar.logout")}
                    </span>
                  </button>
                </div>
              </aside>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
