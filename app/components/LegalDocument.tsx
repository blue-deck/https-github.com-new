"use client";

import { useLanguage } from "./LanguageProvider";
import styles from "./LegalDocument.module.css";
import { PublicPageShell } from "./PublicSiteChrome";

export type LegalSection = {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  closing?: string;
};

export type LegalContent = {
  eyebrow: string;
  title: string;
  intro: string;
  sections: LegalSection[];
};

const contactAddress = "info@bluedeck.app";

/** Privacy Policy and Terms of Use: the same page with different content. */
export function LegalDocument({
  version,
  content,
}: {
  version: string;
  content: Record<"en" | "tr", LegalContent>;
}) {
  const { language } = useLanguage();
  const document = content[language];
  const effectiveDate = new Intl.DateTimeFormat(
    language === "tr" ? "tr-TR" : "en-GB",
    { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
  ).format(new Date(`${version}T00:00:00Z`));

  return (
    <div data-i18n-ignore lang={language}>
      <PublicPageShell
        eyebrow={document.eyebrow}
        title={document.title}
        intro={document.intro}
      >
        <div className={`bd-public-container ${styles.layout}`}>
          <nav
            className={styles.contents}
            aria-label={language === "tr" ? "İçindekiler" : "Contents"}
          >
            <p>{language === "tr" ? "İçindekiler" : "Contents"}</p>
            <ol>
              {document.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>

          <div className={styles.document}>
            <p className={styles.version}>
              {language === "tr" ? "Yürürlük tarihi: " : "Effective date: "}
              <time dateTime={version}>{effectiveDate}</time>
            </p>
            {document.sections.map((section) => (
              <section key={section.id} id={section.id}>
                <h2>{section.title}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{withContactLink(paragraph)}</p>
                ))}
                {section.bullets ? (
                  <ul>
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{withLeadingLabel(bullet)}</li>
                    ))}
                  </ul>
                ) : null}
                {section.closing ? <p>{section.closing}</p> : null}
              </section>
            ))}
          </div>
        </div>
      </PublicPageShell>
    </div>
  );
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
