import { languages, type Language } from "../../../lib/languages";

/** The languages an article can be written in, each called by its own name. */
export const articleLanguages = languages.map(({ code, name }) => ({
  value: code,
  label: name,
  lang: code,
}));

const names: Record<Language, Record<Language, string>> = {
  en: { en: "English", tr: "Turkish" },
  tr: { en: "İngilizce", tr: "Türkçe" },
};

/** What a language is called in the language of the page. */
export function languageName(language: Language, on: Language) {
  return names[on][language];
}
