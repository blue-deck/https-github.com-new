"use client";

import { Menu } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useLayoutEffect, type MouseEvent } from "react";
import { useSignedInUser } from "../../lib/signedInUser";
import { useInstalledApp } from "../../lib/useInstalledApp";
import { useSitePath } from "../../lib/useSitePath";
import { useLanguage } from "../LanguageProvider";
import { ButtonLink } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { areas, isCurrent, type AreaName } from "./areas";
import { LanguageChoice } from "./LanguageChoice";
import { Logo } from "./Logo";
import { MenuList } from "./MenuList";
import styles from "./site.module.css";
import { useMenu } from "./useMenu";

const MemberTools = dynamic(
  () => import("./MemberTools").then((parts) => parts.MemberTools),
  { ssr: false },
);

const copy = {
  en: {
    skip: "Skip to content",
    navigation: "Main menu",
    logIn: "Log in",
    signUp: "Create account",
    openMenu: "Open menu",
    menu: "Menu",
    language: "Language",
  },
  tr: {
    skip: "İçeriğe geç",
    navigation: "Ana menü",
    logIn: "Giriş yap",
    signUp: "Hesap aç",
    openMenu: "Menüyü aç",
    menu: "Menü",
    language: "Dil",
  },
};

type Viewer = "member" | "visitor";

/** What is always at hand; some of it only for one kind of viewer. */
const links: Array<{ area: AreaName; only?: Viewer }> = [
  { area: "dashboard", only: "member" },
  { area: "yachts", only: "member" },
  { area: "messages", only: "member" },
  { area: "features", only: "visitor" },
  { area: "blog" },
  { area: "about", only: "visitor" },
  { area: "support" },
];

/**
 * One header for every page. Only the browser knows who looks at it: until it
 * is asked, the links for both kinds of viewers are there and the style sheet
 * shows the right ones.
 */
export function SiteHeader() {
  const { language } = useLanguage();
  const c = copy[language];
  const pathname = useSitePath();
  const installed = useInstalledApp();
  const user = useSignedInUser();
  const isAsking = user === null;
  const viewer: Viewer = user ? "member" : "visitor";

  useLayoutEffect(() => {
    // `beforeFirstPaint` in app/layout.tsx sets it; members come and go later.
    if (isAsking) return;
    document.documentElement.toggleAttribute("data-member", Boolean(user));
  }, [isAsking, user]);

  return (
    <header className={styles.header} data-site-header>
      <a className={styles.skip} href="#main-content" onClick={skipToContent}>
        {c.skip}
      </a>
      <div className={styles.bar}>
        <Logo first />
        <nav className={styles.navigation} aria-label={c.navigation}>
          {links
            .filter(({ only }) => isAsking || !only || only === viewer)
            .filter(({ area }) => !installed || !aboutBlueDeck.includes(area))
            .map(({ area, only }) => (
              <Link
                key={area}
                href={areas[area].href}
                aria-current={isCurrent(pathname, area) ? "page" : undefined}
                data-only={isAsking ? only : undefined}
              >
                {areas[area][language]}
              </Link>
            ))}
        </nav>
        {user ? (
          <div className={styles.tools}>
            <MemberTools userId={user} />
          </div>
        ) : (
          <div
            className={styles.tools}
            data-only={isAsking ? viewer : undefined}
          >
            <LanguageChoice />
            <Link href="/login" className={styles.logIn}>
              {c.logIn}
            </Link>
            <Link href="/signup" className={styles.signUp}>
              {c.signUp}
            </Link>
            <VisitorMenu />
          </div>
        )}
      </div>
    </header>
  );
}

const visitorMenu = ["features", "blog", "about", "trust", "support"] as const;

/** Whoever has the app does not need to be told about it. */
const aboutBlueDeck: readonly AreaName[] = ["features", "blog", "about"];

/** Where the screen is too narrow for everything in one line. */
function VisitorMenu() {
  const c = copy[useLanguage().language];
  const installed = useInstalledApp();
  const menu = useMenu();
  return (
    <>
      <button
        type="button"
        className={styles.openMenu}
        aria-label={c.openMenu}
        aria-haspopup="dialog"
        onClick={menu.open}
      >
        <Menu aria-hidden />
      </button>
      {menu.isOpen ? (
        <Dialog
          placement="side"
          title={c.menu}
          onClose={menu.close}
          footer={
            <div className={styles.menuFoot}>
              <ButtonLink href="/login" onClick={menu.close}>
                {c.logIn}
              </ButtonLink>
              <ButtonLink href="/signup" tone="primary" onClick={menu.close}>
                {c.signUp}
              </ButtonLink>
            </div>
          }
        >
          <MenuList
            label={c.menu}
            names={visitorMenu.filter(
              (area) => !installed || !aboutBlueDeck.includes(area),
            )}
            onLeave={menu.close}
          />
          <div className={styles.menuLanguage}>
            <span aria-hidden>{c.language}</span>
            <LanguageChoice />
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

function skipToContent(event: MouseEvent) {
  const target =
    document.getElementById("main-content") || document.querySelector("main");
  if (!target) return;
  event.preventDefault();
  if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
}
