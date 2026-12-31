import type { Language } from "./languages";
import { searchText } from "./searchText";

/**
 * Places every yacht has. A known one is kept in English and shown in the
 * language of the reader; whatever else somebody writes stays as it is.
 */
const places: ReadonlyArray<Readonly<Record<Language, string>>> = [
  { en: "Engine room", tr: "Makine dairesi" },
  { en: "Bridge", tr: "Köprüüstü" },
  { en: "Flybridge", tr: "Üst güverte (flybridge)" },
  { en: "Foredeck", tr: "Baş güverte" },
  { en: "Aft deck", tr: "Kıç güverte" },
  { en: "Side decks", tr: "Yan güverteler" },
  { en: "Swim platform", tr: "Yüzme platformu" },
  { en: "Hull", tr: "Gövde" },
  { en: "Under water", tr: "Su altı" },
  { en: "Bilge", tr: "Sintine" },
  { en: "Anchor locker", tr: "Zincirlik" },
  { en: "Mast and rigging", tr: "Direk ve arma" },
  { en: "Tender", tr: "Servis botu" },
  { en: "Garage", tr: "Garaj" },
  { en: "Saloon", tr: "Salon" },
  { en: "Galley", tr: "Mutfak" },
  { en: "Master cabin", tr: "Ana kamara" },
  { en: "Guest cabins", tr: "Misafir kamaraları" },
  { en: "Crew area", tr: "Mürettebat bölümü" },
  { en: "Bathroom", tr: "Banyo" },
  { en: "Laundry", tr: "Çamaşırhane" },
  { en: "Storage", tr: "Depo" },
];

export function placeLabel(place: string, language: Language) {
  return places.find(({ en }) => en === place)?.[language] || place;
}

/** What is kept for something that somebody wrote or chose. */
export function placeFrom(written: string) {
  const wanted = searchText(written);
  const known = places.find(
    ({ en, tr }) => searchText(en) === wanted || searchText(tr) === wanted,
  );
  return known?.en || written.trim();
}

/** Suggestions while somebody types: this yacht's own places come first. */
export function placeIdeas(
  written: string,
  own: readonly string[],
  language: Language,
) {
  const wanted = searchText(written);
  return [...new Set([...own, ...places.map(({ en }) => en)])]
    .map((place) => placeLabel(place, language))
    .filter((label) => {
      const known = searchText(label);
      return known.includes(wanted) && known !== wanted;
    });
}
