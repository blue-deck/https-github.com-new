"use client";

import { MapPin } from "lucide-react";
import { useState } from "react";
import { placeLabel } from "../lib/places";
import { useLocationSuggestions } from "../lib/useLocationSuggestions";
import { useLanguage } from "./LanguageProvider";
import { Combobox } from "./ui/Combobox";
import type { FieldControl } from "./ui/Form";

const copy = {
  en: { placeholder: "City, port or country", searching: "Searching…" },
  tr: { placeholder: "Şehir, liman veya ülke", searching: "Aranıyor…" },
};

/** A place with suggestions; any other text may be typed as well. */
export function LocationField({
  control,
  value,
  onChange,
  disabled,
}: {
  control: FieldControl;
  value: string;
  onChange: (location: string) => void;
  disabled?: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  // A place that is already there needs no suggestions until it is changed.
  const [typing, setTyping] = useState(false);
  const { suggestions, searching } = useLocationSuggestions(value, typing);
  return (
    <Combobox
      control={control}
      // Kept in English, but read in the language of the page.
      value={typing ? value : placeLabel(value, language)}
      placeholder={c.placeholder}
      mark={<MapPin size={17} />}
      options={suggestions.map((place) => ({
        ...place,
        label: placeLabel(place.label, language),
      }))}
      message={searching ? c.searching : ""}
      maxLength={120}
      disabled={disabled}
      onType={(text) => {
        setTyping(true);
        onChange(text);
      }}
      onSelect={(index) => {
        setTyping(false);
        onChange(suggestions[index].label.slice(0, 120));
      }}
      onClose={() => setTyping(false)}
    />
  );
}
