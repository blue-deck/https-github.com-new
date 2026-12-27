import { translatePhrase, type Language } from "./i18n";
import type {
  JobApplicationJobAvailability,
  JobApplicationStatus,
} from "./jobApplications";
import type { JobPostState } from "./jobPosts";

/** What job posts and applications are called on every page. */

type Label = {
  tone: "neutral" | "info" | "success" | "warning" | "danger";
} & Record<Language, string>;

const postStates: Record<JobPostState, Label> = {
  draft: { tone: "warning", en: "Draft", tr: "Taslak" },
  published: { tone: "success", en: "Online", tr: "Yayında" },
  expired: { tone: "neutral", en: "Expired", tr: "Süresi doldu" },
  filled: { tone: "info", en: "Filled", tr: "Dolduruldu" },
  cancelled: { tone: "neutral", en: "Closed", tr: "Kapatıldı" },
  removed: { tone: "danger", en: "Removed", tr: "Kaldırıldı" },
};

export function jobPostStateLabel(state: JobPostState, language: Language) {
  return { tone: postStates[state].tone, text: postStates[state][language] };
}

const forEmployer: Record<JobApplicationStatus, Label> = {
  submitted: { tone: "info", en: "New", tr: "Yeni" },
  reviewing: { tone: "warning", en: "In review", tr: "İnceleniyor" },
  shortlisted: { tone: "info", en: "Shortlisted", tr: "Kısa listede" },
  hired: { tone: "success", en: "Hired", tr: "İşe alındı" },
  rejected: { tone: "neutral", en: "Not selected", tr: "Uygun bulunmadı" },
  withdrawn: { tone: "neutral", en: "Withdrawn", tr: "Geri çekildi" },
};

/** The state of an application as the employer reads it. */
export function employerApplicationLabel(
  status: JobApplicationStatus,
  language: Language,
) {
  return {
    tone: forEmployer[status].tone,
    text: forEmployer[status][language],
  };
}

const forApplicant: Record<JobApplicationStatus, Label> = {
  submitted: { tone: "info", en: "Sent", tr: "Gönderildi" },
  reviewing: { tone: "warning", en: "In review", tr: "İnceleniyor" },
  shortlisted: { tone: "info", en: "Shortlisted", tr: "Kısa listedesiniz" },
  hired: { tone: "success", en: "Hired", tr: "İşe alındınız" },
  rejected: { tone: "neutral", en: "Not selected", tr: "Olumsuz sonuçlandı" },
  withdrawn: { tone: "neutral", en: "Withdrawn", tr: "Geri çektiniz" },
};

/** The state of an application as the person who sent it reads it. */
export function applicantApplicationLabel(
  status: JobApplicationStatus,
  language: Language,
) {
  return {
    tone: forApplicant[status].tone,
    text: forApplicant[status][language],
  };
}

const availabilities: Record<
  Exclude<JobApplicationJobAvailability, "active">,
  Record<Language, string>
> = {
  expired: { en: "Job post expired", tr: "İlanın süresi doldu" },
  filled: { en: "Position filled", tr: "Pozisyon doldu" },
  cancelled: { en: "Job post closed", tr: "İlan kapatıldı" },
  unavailable: { en: "Job post not available", tr: "İlan yayında değil" },
};

/** Why a job post is no longer online; empty while it is. */
export function jobAvailabilityLabel(
  availability: JobApplicationJobAvailability,
  language: Language,
) {
  return availability === "active"
    ? ""
    : availabilities[availability][language];
}

/** The database keeps this name once the account of a person is gone. */
const deletedAccount = "Deleted account";

export function isDeletedAccount(name: string) {
  return name === deletedAccount;
}

/** The name of a person in an application, in the member's language. */
export function applicantName(name: string, language: Language) {
  return isDeletedAccount(name) && language === "tr" ? "Silinmiş hesap" : name;
}

/** A skill, a strength or a certificate in the member's language. */
export function jobOptionLabel(option: string, language: Language) {
  // The same English word is also the name of BlueDeck's own administration.
  if (option === "Administration" && language === "tr") return "İdari işler";
  return translatePhrase(option, language);
}
