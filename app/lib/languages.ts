export const languages = [
  { code: "en", label: "EN", flag: "🇬🇧", name: "English" },
  { code: "tr", label: "TR", flag: "🇹🇷", name: "Türkçe" },
] as const;

export type Language = (typeof languages)[number]["code"];

export const defaultLanguage: Language = "en";

export function isLanguage(value: unknown): value is Language {
  return languages.some((language) => language.code === value);
}
