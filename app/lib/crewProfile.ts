import type { CrewCertificate, CvCertificate } from "./crewCertificates";
import type { CrewAvailabilityStatus } from "./crewDiscovery";
import type { ProfileCompletion } from "./crewProfileCompletion";

/** A crew profile: what its owner writes, and what their CV shows of it. */

export const crewProfileAddress = "/api/crew/profile";

export type CrewLanguage = { name: string; level: string };

/** Somebody who can tell about the work of a crew member. */
export type ExperienceReference = {
  name: string;
  role: string;
  phone: string;
  email: string;
};

export type CrewExperience = {
  id: string;
  /** True for work that was not on a yacht. */
  elsewhere: boolean;
  /** The yacht or, elsewhere, the company. */
  name: string;
  position: string;
  /** Calendar days; without an end the crew member still works there. */
  startDate: string;
  endDate: string;
  yachtType: string;
  yachtProgram: string;
  /** With its unit: "45 m" or "150 ft". */
  yachtSize: string;
  location: string;
  duties: string;
  photo: string;
  /** The CV then says so instead of naming anybody. */
  referencesOnRequest: boolean;
  references: ExperienceReference[];
};

/** What the profile and the CV have in common. An empty text is unknown. */
export type CrewDetails = {
  crewId: string;
  name: string;
  photo: string;
  position: string;
  location: string;
  nationality: string;
  dateOfBirth: string;
  gender: string;
  maritalStatus: string;
  heightCm: number | null;
  weightKg: number | null;
  smoker: string;
  visibleTattoos: string;
  phone: string;
  email: string;
  about: string;
  languages: CrewLanguage[];
  skills: string[];
  strengths: string[];
  seekingPositions: string[];
  employmentTypes: string[];
  preferredRegions: string[];
  workPreferences: string[];
  /** What somebody does now comes first, then the latest. */
  experiences: CrewExperience[];
};

/** The profile as its owner sees it. */
export type CrewProfile = CrewDetails & {
  id: string;
  availability: CrewAvailabilityStatus;
  completion: ProfileCompletion;
  /** In the order of the CV. */
  certificates: CrewCertificate[];
};

/** The CV, for whoever may open it; see canViewCrewCv. */
export type CrewCv = CrewDetails & {
  certificates: CvCertificate[];
  /** All photos, the ones on the public profile first. */
  photos: string[];
};

/** What one request can change; the photo has an address of its own. */
export type CrewProfileChanges = Partial<
  Omit<CrewDetails, "crewId" | "photo" | "experiences"> &
    Pick<CrewProfile, "availability">
>;

/** What a member sends of an experience. Its photo travels beside it. */
export type CrewExperienceEntry = Omit<CrewExperience, "id" | "photo">;

/** What a member sends of a paper. Its file is stored before. */
export type CrewCertificateEntry = Omit<
  CrewCertificate,
  "id" | "hasFile" | "file"
>;

export const crewProfileLimits = {
  name: 120,
  location: 120,
  phone: 40,
  email: 254,
  about: 600,
  duties: 600,
  language: 40,
  languages: 12,
  skills: 5,
  strengths: 5,
  seekingPositions: 5,
  references: 5,
} as const;

export const crewLanguageOptions = [
  "English",
  "Turkish",
  "French",
  "Italian",
  "Spanish",
  "German",
  "Greek",
  "Russian",
  "Arabic",
  "Dutch",
  "Portuguese",
  "Croatian",
  "Serbian",
  "Montenegrin",
  "Albanian",
  "Romanian",
  "Bulgarian",
  "Ukrainian",
  "Polish",
  "Danish",
  "Swedish",
  "Norwegian",
  "Finnish",
  "Hebrew",
  "Mandarin Chinese",
  "Japanese",
  "Afrikaans",
  "Armenian",
  "Azerbaijani",
  "Bengali",
  "Bosnian",
  "Catalan",
  "Czech",
  "Estonian",
  "Filipino",
  "Georgian",
  "Hindi",
  "Hungarian",
  "Indonesian",
  "Korean",
  "Kurdish",
  "Latvian",
  "Lithuanian",
  "Macedonian",
  "Malay",
  "Persian",
  "Sinhala",
  "Slovak",
  "Slovenian",
  "Thai",
  "Urdu",
  "Vietnamese",
] as const;

export const crewLanguageLevels = [
  "Basic",
  "Intermediate",
  "Advanced",
  "Fluent",
  "Native",
] as const;

export const crewWorkPreferences = [
  "Private yacht",
  "Charter yacht",
  "Motor yacht",
  "Sailing yacht",
  "Catamaran",
  "8m-20m",
  "20m-40m",
  "40m-60m",
  "60m+",
] as const;

export const crewYachtTypes = [
  "Motor yacht",
  "Sailing yacht",
  "Catamaran",
  "Motor catamaran",
  "Gulet",
  "Expedition yacht",
  "Classic yacht",
  "Support vessel",
  "Chase boat",
  "Commercial vessel",
] as const;

export const crewYachtPrograms = [
  "Private",
  "Charter",
  "Private / Charter",
  "New build",
  "Refit",
  "Delivery",
  "Yard period",
  "Race / Regatta",
] as const;
