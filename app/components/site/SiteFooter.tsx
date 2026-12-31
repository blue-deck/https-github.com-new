"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useLanguage } from "../LanguageProvider";
import { areas, type AreaName } from "./areas";
import { LanguageChoice } from "./LanguageChoice";
import { Logo } from "./Logo";
import styles from "./site.module.css";

const copy = {
  en: {
    about:
      "The operations system for yachts: crew, checklists, documents and the daily work on board in one place.",
    company: "Company",
    legal: "Legal",
    privacy: "Privacy Policy",
    terms: "Terms of Use",
    deletion: "Delete account",
    rights: "All rights reserved.",
  },
  tr: {
    about:
      "Yatlar için operasyon sistemi: mürettebat, kontrol listeleri, belgeler ve teknedeki günlük işler tek yerde.",
    company: "Şirket",
    legal: "Yasal",
    privacy: "Gizlilik Politikası",
    terms: "Kullanım Şartları",
    deletion: "Hesap silme",
    rights: "Tüm hakları saklıdır.",
  },
};

/** As long as a page is open, the year stays the same. */
const neverChanges = () => () => {};
const thisYear = () => new Date().getFullYear();
/** The page may have been made in another year, see next.config.ts. */
const yearOfThePage = () => Number(process.env.BLUEDECK_YEAR) || thisYear();

export function SiteFooter() {
  const { language } = useLanguage();
  const year = useSyncExternalStore(neverChanges, thisYear, yearOfThePage);
  const c = copy[language];
  const named = (names: AreaName[]) =>
    names.map((name) => ({
      href: areas[name].href,
      text: areas[name][language],
    }));
  return (
    <footer className={styles.footer}>
      <div className={styles.footerTop}>
        <div className={styles.footerAbout}>
          <Logo />
          <p>{c.about}</p>
          <a href="mailto:info@bluedeck.app">info@bluedeck.app</a>
        </div>
        <FooterLinks title="BlueDeck" links={named(["features", "blog"])} />
        <FooterLinks
          title={c.company}
          links={named(["about", "trust", "support"])}
        />
        <FooterLinks
          title={c.legal}
          links={[
            { href: "/privacy", text: c.privacy },
            { href: "/terms", text: c.terms },
            { href: "/account-deletion", text: c.deletion },
          ]}
        />
      </div>
      <div className={styles.footerEnd}>
        <p>
          © {year} BlueDeck. {c.rights}
        </p>
        <LanguageChoice />
      </div>
    </footer>
  );
}

function FooterLinks({
  title,
  links,
}: {
  title: string;
  links: Array<{ href: string; text: string }>;
}) {
  return (
    <nav aria-label={title} className={styles.footerLinks}>
      <p aria-hidden>{title}</p>
      <ul>
        {links.map(({ href, text }) => (
          <li key={href}>
            <Link href={href}>{text}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
