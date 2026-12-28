import type { Language } from "./languages";
import type { ReportReason, SubjectKind } from "./memberSubjects";

const reasons: Record<ReportReason, Record<Language, string>> = {
  spam: { en: "Spam or advertising", tr: "Spam veya reklam" },
  fraud: {
    en: "Fraud or a request for money",
    tr: "Dolandırıcılık veya para talebi",
  },
  inappropriate: {
    en: "Offensive or sexual content",
    tr: "Uygunsuz veya cinsel içerik",
  },
  harassment: { en: "Harassment or threats", tr: "Taciz veya tehdit" },
  false_information: {
    en: "False information or a fake profile",
    tr: "Yanlış bilgi veya sahte profil",
  },
  other: { en: "Something else", tr: "Başka bir neden" },
};

/** Why somebody reported a person, a job post or a message. */
export function reportReasonLabel(reason: ReportReason, language: Language) {
  return reasons[reason][language];
}

const subjects: Record<SubjectKind, Record<Language, string>> = {
  crew: { en: "Profile", tr: "Profil" },
  job: { en: "Job post", tr: "İlan" },
  application: { en: "Application", tr: "Başvuru" },
  conversation: { en: "Conversation", tr: "Mesajlaşma" },
  invitation: { en: "Invitation", tr: "Davet" },
  team: { en: "Couple or team request", tr: "Çift veya ekip isteği" },
  captain: { en: "Captain", tr: "Kaptan" },
  crew_member: { en: "Crew member", tr: "Mürettebat" },
};

/** What a report is about. */
export function reportSubjectLabel(kind: SubjectKind, language: Language) {
  return subjects[kind][language];
}
