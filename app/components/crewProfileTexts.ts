import {
  countryOptionFromNationalityValue,
  countryWithFlag,
} from "../lib/countries";
import { translatePhrase } from "../lib/i18n";
import type { Language } from "../lib/languages";

/** A country as the profile has it, with its flag. */
export function nationalityLabel(value: string, language: Language) {
  const country = countryOptionFromNationalityValue(value);
  return country
    ? countryWithFlag(country, language)
    : translatePhrase(value, language);
}

/** What the parts of a profile are called, on its page and on the CV. */
export const crewProfileTexts = {
  en: {
    anyPosition: "Yacht crew",
    photos: "Photos",
    personalDetails: "Personal details",
    nationality: "Nationality",
    location: "Location",
    gender: "Gender",
    maritalStatus: "Marital status",
    height: "Height",
    weight: "Weight",
    smoker: "Smoker",
    visibleTattoos: "Visible tattoos",
    languages: "Languages",
    skills: "Skills",
    strengths: "Strengths",
  },
  tr: {
    anyPosition: "Yat mürettebatı",
    photos: "Fotoğraflar",
    personalDetails: "Kişisel bilgiler",
    nationality: "Uyruk",
    location: "Konum",
    gender: "Cinsiyet",
    maritalStatus: "Medeni durum",
    height: "Boy",
    weight: "Kilo",
    smoker: "Sigara",
    visibleTattoos: "Görünür dövme",
    languages: "Diller",
    skills: "Beceriler",
    strengths: "Güçlü yönler",
  },
};
