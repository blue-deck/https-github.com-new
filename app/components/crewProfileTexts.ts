import {
  countryOptionFromNationalityValue,
  countryWithFlag,
} from "../lib/countries";
import { translatePhrase, type Language } from "../lib/i18n";
import { jobOptionLabel } from "../lib/jobLabels";

const availabilities: Record<string, Record<Language, string>> = {
  Available: { en: "Available", tr: "Müsait" },
  "In 1 week": { en: "Available in 1 week", tr: "1 hafta içinde müsait" },
  "In 1 month": { en: "Available in 1 month", tr: "1 ay içinde müsait" },
  "Open to offers": { en: "Open to offers", tr: "Tekliflere açık" },
  "Not available": { en: "Not available", tr: "Müsait değil" },
};

/** When somebody can start. */
export function crewAvailabilityLabel(value: string, language: Language) {
  return availabilities[value]?.[language] || translatePhrase(value, language);
}

/** A country as the profile has it, with its flag. */
export function nationalityLabel(value: string, language: Language) {
  const country = countryOptionFromNationalityValue(value);
  return country
    ? countryWithFlag(country, language)
    : translatePhrase(value, language);
}

/** A choice from one of the lists of a profile, such as a skill or a region. */
export function crewChoiceLabel(value: string, language: Language) {
  const length = value.match(/^(\d+)m(?:-(\d+)m|\+)$/);
  if (!length) return jobOptionLabel(value, language);
  const [, from, to] = length;
  if (to) return `${from}–${to} m`;
  return language === "tr" ? `${from} m üzeri` : `Over ${from} m`;
}

/** The texts around a crew profile, in Find Crew and in an application. */
export const crewProfileTexts = {
  en: {
    anyPosition: "Yacht crew",
    nameHidden: "The full name is hidden",
    enlarge: "Open the photo",
    summary: "About",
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
    teamCouple: "Couple or team",
    teamCoupleConnected: "Confirmed connection",
    languages: "Languages",
    skillsAndWishes: "Skills and wishes",
    skills: "Skills",
    characteristics: "Strengths",
    seekingPositions: "Looking for",
    employmentTypes: "Employment",
    workPreferences: "Work preferences",
    preferredLocations: "Preferred regions",
  },
  tr: {
    anyPosition: "Yat mürettebatı",
    nameHidden: "Tam adı gizli",
    enlarge: "Fotoğrafı aç",
    summary: "Hakkında",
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
    teamCouple: "Çift veya ekip",
    teamCoupleConnected: "Onaylı bağlantı",
    languages: "Diller",
    skillsAndWishes: "Beceriler ve tercihler",
    skills: "Beceriler",
    characteristics: "Güçlü yönler",
    seekingPositions: "Aradığı pozisyonlar",
    employmentTypes: "Çalışma türü",
    workPreferences: "Çalışma tercihleri",
    preferredLocations: "Tercih ettiği bölgeler",
  },
};
