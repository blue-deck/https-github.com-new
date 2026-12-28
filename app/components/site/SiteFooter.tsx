"use client";

import Link from "next/link";
import { useLanguage } from "../LanguageProvider";
import { areas, type AreaName } from "./areas";
import { LanguageChoice } from "./LanguageChoice";
import { Logo } from "./Logo";
import styles from "./site.module.css";

const copy = {
  en: {
    about: "Jobs, crew and the daily work on board of yachts, in one place.",
    company: "Company",
    legal: "Legal",
    privacy: "Privacy Policy",
    terms: "Terms of Use",
    deletion: "Delete account",
    rights: "All rights reserved.",
  },
  tr: {
    about: "Yatlarda iş, mürettebat ve teknedeki günlük işler tek yerde.",
    company: "Şirket",
    legal: "Yasal",
    privacy: "Gizlilik Politikası",
    terms: "Kullanım Şartları",
    deletion: "Hesap silme",
    rights: "Tüm hakları saklıdır.",
  },
};

export function SiteFooter() {
  const { language } = useLanguage();
  const c = copy[language];
  const named = (names: AreaName[]) =>
    names.map((name) => ({
      href: areas[name].href,
      text: areas[name][language],
    }));
  return (
    <footer className={styles.footer} data-i18n-ignore>
      <div className={styles.footerTop}>
        <div className={styles.footerAbout}>
          <Logo />
          <p>{c.about}</p>
          <a href="mailto:info@bluedeck.app">info@bluedeck.app</a>
        </div>
        <FooterLinks
          title="BlueDeck"
          links={named(["jobs", "crew", "yachtOs", "blog"])}
        />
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
          © {new Date().getFullYear()} BlueDeck. {c.rights}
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
