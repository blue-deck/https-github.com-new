"use client";

import { placeIdeas } from "../lib/yachtPlaces";
import { useLanguage } from "./LanguageProvider";
import { Combobox } from "./ui/Combobox";
import { Field } from "./ui/Form";

const copy = {
  en: { place: "Where?", example: "Engine room" },
  tr: { place: "Nerede?", example: "Makine dairesi" },
} as const;

/**
 * Somewhere on the yacht. It suggests what others have written there; what is
 * kept of it is placeFrom().
 */
export function PlaceField({
  value,
  places,
  disabled,
  onChange,
}: {
  value: string;
  /** Places this yacht has a name for. */
  places: readonly string[];
  disabled?: boolean;
  onChange: (place: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const ideas = placeIdeas(value, places, language);
  return (
    <Field label={c.place} optional>
      {(control) => (
        <Combobox
          control={control}
          value={value}
          placeholder={c.example}
          maxLength={80}
          disabled={disabled}
          options={ideas.map((label) => ({ key: label, label }))}
          onType={onChange}
          onSelect={(index) => onChange(ideas[index])}
        />
      )}
    </Field>
  );
}
