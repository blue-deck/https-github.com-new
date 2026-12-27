"use client";

import { useMemo, useState } from "react";
import {
  countryNameForLanguage,
  countryOptionFromCode,
  searchNationalityOptions,
} from "../lib/countries";
import { useLanguage } from "./LanguageProvider";
import { Combobox } from "./ui/Combobox";
import type { FieldControl } from "./ui/Form";

const copy = {
  en: {
    placeholder: "Search country",
    clear: "Remove country",
    nothing: "No country found",
  },
  tr: {
    placeholder: "Ülke ara",
    clear: "Ülkeyi kaldır",
    nothing: "Ülke bulunamadı",
  },
};
const maximumShownCountries = 60;

/** One country from the list, kept as its two-letter code. */
export function CountryField({
  control,
  value,
  onChange,
  disabled,
}: {
  control: FieldControl;
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  // Null while nobody is searching: then the chosen country is shown.
  const [search, setSearch] = useState<string | null>(null);
  const chosen = countryOptionFromCode(value);
  const countries = useMemo(
    () =>
      searchNationalityOptions(search || "", language).slice(
        0,
        maximumShownCountries,
      ),
    [language, search],
  );
  const name = chosen ? countryNameForLanguage(chosen, language) : "";
  return (
    <Combobox
      control={control}
      value={search ?? name}
      placeholder={search === null ? c.placeholder : name || c.placeholder}
      mark={chosen?.flag || "🏳️"}
      options={countries.map((country) => ({
        key: country.code,
        label: countryNameForLanguage(country, language),
        mark: country.flag,
      }))}
      message={countries.length ? "" : c.nothing}
      firstIsActive={Boolean(search)}
      disabled={disabled}
      onOpen={() => setSearch("")}
      onType={setSearch}
      onSelect={(index) => onChange(countries[index].code)}
      onClose={() => setSearch(null)}
      clear={
        chosen ? { label: c.clear, onClear: () => onChange("") } : undefined
      }
    />
  );
}
