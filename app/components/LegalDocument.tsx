"use client";

import Link from "next/link";
import { useLanguage } from "./LanguageProvider";
import styles from "./LegalDocument.module.css";
import { PublicPage } from "./site/PublicPage";

export type LegalSection = {
  id: string;
  title: string;
  paragraphs: string[];
  /** What to do, one after the other. */
  steps?: string[];
  bullets?: string[];
  closing?: string;
  link?: { href: string; label: string };
};

export type LegalContent = {
  title: string;
  intro: string;
  sections: LegalSection[];
};

const contactAddress = "info@bluedeck.app";

const copy = {
  en: { contents: "Contents", effective: "Effective date: " },
  tr: { contents: "İçindekiler", effective: "Yürürlük tarihi: " },
};

/**
 * Privacy Policy, Terms of Use and the way to delete an account: the same page
 * with different content. Only what a member agrees to has a version.
 */
export function LegalDocument({
  version,
  content,
}: {
  version?: string;
  content: Record<"en" | "tr", LegalContent>;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { title, intro, sections } = content[language];

  return (
    <PublicPage title={title} intro={intro}>
      <div className={styles.layout}>
        <nav className={styles.contents} aria-label={c.contents}>
          <p aria-hidden>{c.contents}</p>
          <ol>
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.title}</a>
              </li>
            ))}
          </ol>
        </nav>

        <div className={styles.document}>
          {version ? (
            <p className={styles.version}>
              {c.effective}
              <time dateTime={version}>{longDate(version, language)}</time>
            </p>
          ) : null}
          {sections.map((section) => (
            <section key={section.id} id={section.id}>
              <h2>{section.title}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{withContactLink(paragraph)}</p>
              ))}
              {section.steps ? (
                <ol>
                  {section.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              ) : null}
              {section.bullets ? (
                <ul>
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{withLeadingLabel(bullet)}</li>
                  ))}
                </ul>
              ) : null}
              {section.closing ? <p>{section.closing}</p> : null}
              {section.link ? (
                <p>
                  <Link href={section.link.href}>{section.link.label}</Link>
                </p>
              ) : null}
            </section>
          ))}
        </div>
      </div>
    </PublicPage>
  );
}

function longDate(day: string, language: "en" | "tr") {
  return new Intl.DateTimeFormat(language === "tr" ? "tr-TR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

function withContactLink(text: string) {
  const [before, ...rest] = text.split(contactAddress);
  if (rest.length === 0) return text;
  return (
    <>
      {before}
      <a href={`mailto:${contactAddress}`}>{contactAddress}</a>
      {rest.join(contactAddress)}
    </>
  );
}

/** "Account: name, email…" reads better with the first words emphasised. */
function withLeadingLabel(text: string) {
  const colon = text.indexOf(": ");
  if (colon < 1) return text;
  return (
    <>
      <strong>{text.slice(0, colon + 1)}</strong>
      {text.slice(colon + 1)}
    </>
  );
}
