import {
  experienceTime,
  experienceYears,
  yachtDetails,
} from "../../../components/crewExperienceTexts";
import {
  crewChoiceLabel,
  crewProfileTexts,
} from "../../../components/crewProfileTexts";
import {
  countryNameForLanguage,
  countryOptionFromNationalityValue,
} from "../../../lib/countries";
import type { CvCertificate } from "../../../lib/crewCertificates";
import { formatCrewExperienceDuration } from "../../../lib/crewExperience";
import type { CrewCv, CrewExperience } from "../../../lib/crewProfile";
import { formatDay } from "../../../lib/dates";
import { translatePhrase } from "../../../lib/i18n";
import type { Language } from "../../../lib/languages";
import { placeLabel } from "../../../lib/places";
import { positionLabel } from "../../../lib/yachtLabels";

const copy = {
  en: {
    about: "About me",
    onYachts: "Yacht experience",
    elsewhere: "Other experience",
    reference: "Reference",
    onRequest: "References on request.",
    documents: "Documents",
    validUntil: (day: string) => `Valid until ${day}`,
    noExpiry: "Does not expire",
    dateOfBirth: "Date of birth",
  },
  tr: {
    about: "Hakkımda",
    onYachts: "Yat deneyimi",
    elsewhere: "Diğer deneyim",
    reference: "Referans",
    onRequest: "Referans istendiğinde verilir.",
    documents: "Belgeler",
    validUntil: (day: string) => `Geçerlilik: ${day}`,
    noExpiry: "Süresi dolmaz",
    dateOfBirth: "Doğum tarihi",
  },
} as const;

export type CvContact = {
  kind: "phone" | "email" | "place";
  text: string;
  /** Calls the number or begins a mail. */
  href?: string;
};
export type CvContent = ReturnType<typeof cvContent>;
export type CvWork = CvContent["work"][number]["places"][number];

/**
 * Everything a CV says, in one language and in its order. The page and the PDF
 * both show exactly this.
 */
export function cvContent(cv: CrewCv, language: Language) {
  const c = copy[language];
  const labels = crewProfileTexts[language];
  const own = (value: string) => translatePhrase(value, language);
  const { yachtYears, otherYears } = experienceYears(cv.experiences);
  const country = countryOptionFromNationalityValue(cv.nationality);

  const work = [
    { title: c.onYachts, elsewhere: false, years: yachtYears },
    { title: c.elsewhere, elsewhere: true, years: otherYears },
  ].map(({ title, elsewhere, years }) => ({
    title,
    duration: years > 0 ? formatCrewExperienceDuration(years, language) : "",
    places: cv.experiences
      .filter((experience) => experience.elsewhere === elsewhere)
      .map((experience) => place(experience, language)),
  }));
  const details = [
    [c.dateOfBirth, formatDay(cv.dateOfBirth, language)],
    [
      labels.nationality,
      country ? countryNameForLanguage(country, language) : cv.nationality,
    ],
    [labels.gender, own(cv.gender)],
    [labels.maritalStatus, own(cv.maritalStatus)],
    [labels.height, cv.heightCm ? `${cv.heightCm} cm` : ""],
    [labels.weight, cv.weightKg ? `${cv.weightKg} kg` : ""],
    [labels.smoker, own(cv.smoker)],
    [labels.visibleTattoos, own(cv.visibleTattoos)],
  ];
  const choices = [
    [labels.skills, cv.skills],
    [labels.characteristics, cv.strengths],
    [labels.employmentTypes, cv.employmentTypes],
    [labels.workPreferences, cv.workPreferences],
    [labels.preferredLocations, cv.preferredRegions],
  ] as const;

  return {
    name: cv.name,
    position: positionLabel(cv.position, language) || labels.anyPosition,
    photo: cv.photo,
    contacts: contactsOf({
      ...cv,
      place: placeLabel(cv.location, language),
    }),
    about: { title: c.about, text: cv.about },
    work: work.filter(({ places }) => places.length),
    documents: {
      title: c.documents,
      items: cv.certificates.map((paper) => ({
        name: own(paper.name),
        validity: validity(paper, language),
      })),
    },
    details: {
      title: labels.personalDetails,
      items: details
        .filter(([, value]) => value)
        .map(([label, value]) => ({ label, value })),
    },
    languages: {
      title: labels.languages,
      items: cv.languages.map(({ name, level }) => ({
        label: own(name),
        value: own(level),
      })),
    },
    choices: choices
      .filter(([, words]) => words.length)
      .map(([label, words]) => ({
        label,
        items: words.map((word) => crewChoiceLabel(word, language)),
      })),
  };
}

function place(experience: CrewExperience, language: Language) {
  const c = copy[language];
  return {
    id: experience.id,
    name: experience.name,
    position: positionLabel(experience.position, language),
    time: experienceTime(experience, language),
    details: [
      yachtDetails(experience, language),
      placeLabel(experience.location, language),
    ]
      .filter(Boolean)
      .join(" · "),
    duties: experience.duties,
    photo: experience.photo,
    reference: c.reference,
    onRequest: experience.referencesOnRequest ? c.onRequest : "",
    references: experience.references.map(({ name, role, phone, email }) => ({
      name,
      role: positionLabel(role, language),
      contacts: contactsOf({ phone, email }),
    })),
  };
}

function validity(paper: CvCertificate, language: Language) {
  const c = copy[language];
  if (paper.neverExpires) return c.noExpiry;
  return paper.validUntil
    ? c.validUntil(formatDay(paper.validUntil, language))
    : "";
}

function contactsOf(texts: Partial<Record<CvContact["kind"], string>>) {
  return (["phone", "email", "place"] as const).flatMap((kind): CvContact[] => {
    const text = texts[kind];
    return text ? [{ kind, text, href: contactLink(kind, text) }] : [];
  });
}

/** What somebody typed becomes a link only when it cannot be anything else. */
function contactLink(kind: CvContact["kind"], text: string) {
  if (kind === "phone") {
    const number = text.replace(/[\s().-]/g, "");
    return /^\+?\d{5,20}$/.test(number) ? `tel:${number}` : undefined;
  }
  return kind === "email" && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(text)
    ? `mailto:${encodeURIComponent(text).replace("%40", "@")}`
    : undefined;
}
