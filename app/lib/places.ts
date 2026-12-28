import { countryList } from "./countryList";
import type { Language } from "./languages";
import { searchText } from "./searchText";

type Names = Record<Language, string>;

/** What a country is usually called after the name of a town. */
const knownAs: Record<string, Names> = {
  AE: { en: "UAE", tr: "BAE" },
  TR: { en: "Turkey", tr: "Türkiye" },
  US: { en: "United States", tr: "ABD" },
};

const alsoWritten: Record<string, readonly string[]> = {
  CZ: ["Czech Republic", "Çek Cumhuriyeti"],
  GB: ["UK", "Great Britain"],
  NL: ["The Netherlands", "Holland"],
  US: ["USA"],
};

const countries = new Map<string, Names>();
for (const [code, en, tr] of countryList) {
  const names = knownAs[code] ?? { en, tr };
  for (const name of [
    en,
    tr,
    names.en,
    names.tr,
    ...(alsoWritten[code] ?? []),
  ]) {
    countries.set(searchText(name), names);
  }
}

/**
 * A place with its country in the language of the reader. It is kept as it was
 * chosen, "Bodrum, Turkey", or as somebody wrote it.
 */
export function placeLabel(place: string, language: Language) {
  const parts = place.split(",");
  const last = parts.length - 1;
  const country = countries.get(searchText(parts[last]));
  if (!country) return place;
  return parts
    .map((part, index) => {
      // Monaco lies in Monaco, but the Georgia of the United States is none.
      const isCountry =
        index === last || countries.get(searchText(part)) === country;
      return isCountry ? part.replace(/\S(?:.*\S)?/, country[language]) : part;
    })
    .join(",");
}

/** A place in every language it may be looked for in. */
export function placeWords(place: string) {
  return [place, placeLabel(place, "en"), placeLabel(place, "tr")].join(" | ");
}
