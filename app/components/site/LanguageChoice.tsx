"use client";

import { languages } from "../../lib/languages";
import { useLanguage } from "../LanguageProvider";
import styles from "./site.module.css";

/** The language of the whole site, changed with one tap. */
export function LanguageChoice() {
  const { language, setLanguage } = useLanguage();
  return (
    <div
      role="group"
      aria-label={language === "tr" ? "Dil" : "Language"}
      className={styles.languages}
    >
      {languages.map(({ code, label, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-label={`${label}, ${name}`}
          aria-pressed={code === language}
          onClick={() => setLanguage(code)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
