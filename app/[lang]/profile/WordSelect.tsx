"use client";

import { useLanguage } from "../../components/LanguageProvider";
import type { FieldControl } from "../../components/ui/Form";
import { translatePhrase } from "../../lib/i18n";

const nothing = { en: "Not stated", tr: "Belirtilmedi" } as const;

/** One word out of a short list, or none. Use it in a <Field>. */
export function WordSelect({
  control,
  words,
  value,
  required,
  disabled,
  onChange,
}: {
  control: FieldControl;
  words: readonly string[];
  value: string;
  /** There is no going back to nothing. */
  required?: boolean;
  disabled: boolean;
  onChange: (word: string) => void;
}) {
  const { language } = useLanguage();
  return (
    <select
      {...control}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {required ? (
        <option value="" disabled>
          {language === "tr" ? "Seçin" : "Select"}
        </option>
      ) : (
        <option value="">{nothing[language]}</option>
      )}
      {value && !words.includes(value) ? (
        <option value={value}>{translatePhrase(value, language)}</option>
      ) : null}
      {words.map((word) => (
        <option key={word} value={word}>
          {translatePhrase(word, language)}
        </option>
      ))}
    </select>
  );
}
