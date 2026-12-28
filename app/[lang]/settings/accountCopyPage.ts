import { crewAvailabilityLabel } from "../../components/crewProfileTexts";
import { jobSearchLabel } from "../jobs/jobSearchTerms";
import { accountType } from "../../lib/accountTypes";
import { CONTACT_TOPIC_LABELS } from "../../lib/contactForm";
import {
  countryNameForLanguage,
  countryOptionFromNationalityValue,
} from "../../lib/countries";
import { translatePhrase } from "../../lib/i18n";
import type { Language } from "../../lib/languages";
import {
  formatJobEmploymentType,
  isJobEmploymentType,
} from "../../lib/jobPosts";
import { isMarketplaceAccountRole } from "../../lib/marketplaceCapabilities";
import type { ReportReason, SubjectKind } from "../../lib/memberSubjects";
import type {
  NotificationFacts,
  NotificationKind,
} from "../../lib/notifications";
import { notificationText } from "../../lib/notificationTexts";
import { reportReasonLabel, reportSubjectLabel } from "../../lib/reportLabels";
import { departmentLabel, positionLabel } from "../../lib/yachtLabels";

// Draws the copy of a member's data as one page that opens in every browser,
// without a connection and without BlueDeck.

type Texts = Record<string, readonly [en: string, tr: string]>;

const locales: Record<Language, string> = { en: "en-GB", tr: "tr-TR" };

/** The parts of the page, in this order. */
const sections: Texts = {
  account: ["Account", "Hesap"],
  profile: ["Profile and CV", "Profil ve CV"],
  experiences: ["Experience", "Deneyim"],
  references: ["References", "Referanslar"],
  documents: ["Documents", "Belgeler"],
  photos: ["Photos", "Fotoğraflar"],
  applications: ["Job applications", "İş başvuruları"],
  savedJobs: ["Saved job posts", "Kaydedilen ilanlar"],
  teamLinks: ["Couple and team links", "Çift ve ekip bağlantıları"],
  placesOnBoard: ["Yachts you work on", "Görevli olduğunuz yatlar"],
  invitations: ["Invitations", "Davetler"],
  finishedTasks: ["Tasks you finished", "Tamamladığınız görevler"],
  yachts: ["Your yachts", "Yatlarınız"],
  jobPosts: ["Your job posts", "İlanlarınız"],
  savedCrew: ["Saved crew", "Kaydedilen mürettebat"],
  conversations: ["Conversations", "Mesajlaşmalar"],
  blockedPeople: ["People you blocked", "Engellediğiniz kişiler"],
  reports: ["Your reports", "Şikâyetleriniz"],
  messagesToBlueDeck: ["Messages to BlueDeck", "BlueDeck’e mesajlarınız"],
  jobAlerts: ["Alerts for new jobs", "Yeni ilan uyarıları"],
  notificationSettings: ["Notification settings", "Bildirim ayarları"],
  devices: ["Devices with notifications", "Bildirim alan cihazlar"],
  notifications: ["Notifications", "Bildirimler"],
  acceptedPolicies: ["Accepted policies", "Onaylanan metinler"],
};

/** What every fact is called. A section lists its facts in this order. */
const facts: Texts = {
  title: ["Title", "Başlık"],
  person: ["Person", "Kişi"],
  reported: ["Reported", "Şikâyet edilen"],
  reason: ["Reason", "Neden"],
  job: ["Job", "İlan"],
  jobNumber: ["Job post number", "İlan numarası"],
  name: ["Name", "Ad"],
  crewId: ["Crew ID", "Crew ID"],
  email: ["E-mail address", "E-posta adresi"],
  phone: ["Phone", "Telefon"],
  type: ["Type", "Tür"],
  task: ["Task", "Görev"],
  checklist: ["Checklist", "Kontrol listesi"],
  yacht: ["Yacht", "Yat"],
  workplace: ["Workplace", "İş yeri"],
  role: ["Role", "Görevi"],
  company: ["Company", "Şirket"],
  topic: ["Subject", "Konu"],
  writtenBy: ["Written by", "Yazan"],
  message: ["Message", "Mesaj"],
  position: ["Position", "Pozisyon"],
  positions: ["Positions", "Pozisyonlar"],
  department: ["Department", "Departman"],
  seekingPositions: ["Looking for", "Aradığı pozisyonlar"],
  availability: ["Availability", "Müsaitlik"],
  preferredEmployment: ["Preferred contracts", "Tercih edilen çalışma"],
  preferredLocations: ["Preferred areas", "Tercih edilen bölgeler"],
  workPreferences: ["Work preferences", "Çalışma tercihleri"],
  employmentType: ["Contract", "Çalışma türü"],
  category: ["Category", "Kategori"],
  number: ["Number", "Numara"],
  issuer: ["Issued by", "Veren kurum"],
  issuedOn: ["Issued on", "Veriliş tarihi"],
  expiresOn: ["Valid until", "Geçerlilik sonu"],
  noExpiry: ["Never expires", "Süresiz"],
  location: ["Location", "Konum"],
  nationality: ["Nationality", "Uyruk"],
  dateOfBirth: ["Date of birth", "Doğum tarihi"],
  placeOfBirth: ["Place of birth", "Doğum yeri"],
  gender: ["Gender", "Cinsiyet"],
  maritalStatus: ["Marital status", "Medeni durum"],
  heightCm: ["Height (cm)", "Boy (cm)"],
  weightKg: ["Weight (kg)", "Kilo (kg)"],
  smoker: ["Smoker", "Sigara"],
  visibleTattoos: ["Visible tattoos", "Görünür dövme"],
  languages: ["Languages", "Diller"],
  skills: ["Skills", "Beceriler"],
  characteristics: ["Strengths", "Güçlü yönler"],
  summary: ["Professional summary", "Profesyonel özet"],
  passportNumber: ["Passport number", "Pasaport numarası"],
  passportExpiry: ["Passport valid until", "Pasaport geçerliliği"],
  seamanBookExpiry: [
    "Seaman’s book valid until",
    "Gemiadamı cüzdanı geçerliliği",
  ],
  visaCountry: ["Visa", "Vize"],
  visaExpiry: ["Visa valid until", "Vize geçerliliği"],
  stcwExpiry: ["STCW valid until", "STCW geçerliliği"],
  medicalExpiry: ["Medical valid until", "Sağlık belgesi geçerliliği"],
  emergencyContact: ["Emergency contact", "Acil durumda aranacak kişi"],
  yachtType: ["Yacht type", "Yat türü"],
  yachtSize: ["Yacht size", "Yat boyu"],
  program: ["Program", "Program"],
  model: ["Model", "Model"],
  flag: ["Flag", "Bayrak"],
  crewSize: ["Crew size", "Mürettebat sayısı"],
  startDate: ["Start", "Başlangıç"],
  from: ["From", "Başlangıç"],
  to: ["To", "Bitiş"],
  dueOn: ["Due", "Son gün"],
  tasks: ["Tasks", "Görev sayısı"],
  description: ["Description", "Açıklama"],
  language: ["Language", "Dil"],
  byEmail: ["By e-mail", "E-posta ile"],
  topicsOff: ["Switched off", "Kapatılan konular"],
  notes: ["Notes", "Notlar"],
  coverNote: ["Cover note", "Ön yazı"],
  sentWith: ["Sent together with", "Birlikte gönderilen"],
  status: ["Status", "Durum"],
  shownOnCv: ["Shown on the CV", "CV’de gösterilir"],
  shownOnProfile: ["Shown on the profile", "Profilde gösterilir"],
  photo: ["Photo", "Fotoğraf"],
  file: ["File", "Dosya"],
  privacyPolicy: ["Privacy Policy", "Gizlilik Politikası"],
  termsOfUse: ["Terms of Use", "Kullanım Şartları"],
  createdAt: ["Created", "Oluşturma"],
  addedAt: ["Added", "Eklenme"],
  publishedAt: ["Published", "Yayınlanma"],
  sentAt: ["Sent", "Gönderim"],
  savedAt: ["Saved", "Kaydedilme"],
  since: ["Since", "Başlangıç"],
  finishedAt: ["Finished", "Tamamlanma"],
  acceptedAt: ["Accepted", "Onay"],
  lastSignInAt: ["Last login", "Son giriş"],
  lastSeenAt: ["Last used", "Son kullanım"],
  at: ["Date", "Tarih"],
  readAt: ["Seen", "Görülme"],
  history: ["History", "Geçmiş"],
  messages: ["Messages", "Mesajlar"],
  crew: ["Crew", "Mürettebat"],
  documents: ["Documents", "Belgeler"],
  checklists: ["Checklists", "Kontrol listeleri"],
  applications: ["Applications", "Başvurular"],
};

const words: Texts = {
  me: ["You", "Siz"],
  submitted: ["Sent", "Gönderildi"],
  reviewing: ["In review", "İnceleniyor"],
  shortlisted: ["Shortlisted", "Kısa listede"],
  hired: ["Hired", "İşe alındı"],
  rejected: ["Not selected", "Olumsuz sonuçlandı"],
  withdrawn: ["Withdrawn", "Geri çekildi"],
  pending: ["Waiting", "Bekliyor"],
  invited: ["Invited", "Davet edildi"],
  accepted: ["Accepted", "Kabul edildi"],
  declined: ["Declined", "Reddedildi"],
  revoked: ["Cancelled", "İptal edildi"],
  expired: ["Expired", "Süresi doldu"],
  active: ["On board", "Görevde"],
  inactive: ["Left", "Ayrıldı"],
  open: ["Open", "Açık"],
  completed: ["Finished", "Tamamlandı"],
  draft: ["Draft", "Taslak"],
  published: ["Online", "Yayında"],
  closed: ["Closed", "Kapalı"],
  motor_yacht: ["Motor yacht", "Motor yat"],
  sailing_yacht: ["Sailing yacht", "Yelkenli yat"],
  catamaran: ["Catamaran", "Katamaran"],
  gulet: ["Gulet", "Gulet"],
  en: ["English", "İngilizce"],
  tr: ["Turkish", "Türkçe"],
  work: ["Jobs", "İş"],
  yacht: ["Yacht and crew", "Yat ve mürettebat"],
  messages: ["Messages", "Mesajlar"],
  documents: ["Documents", "Belgeler"],
};

const yesOrNo = { yes: ["Yes", "Evet"], no: ["No", "Hayır"] } as const;

/** Facts whose words BlueDeck offers; everything else is the member's own. */
const vocabulary: Record<
  string,
  (value: string, language: Language) => string
> = {
  job: positionLabel,
  role: positionLabel,
  position: positionLabel,
  positions: positionLabel,
  seekingPositions: positionLabel,
  department: departmentLabel,
  availability: crewAvailabilityLabel,
  nationality: countryName,
  visaCountry: countryName,
  type: wordLabel,
  status: wordLabel,
  employmentType: (value, language) =>
    isJobEmploymentType(value)
      ? formatJobEmploymentType(value, language)
      : value,
  language: wordLabel,
  topicsOff: wordLabel,
  topic: topicLabel,
  writtenBy: (value, language) =>
    value === "me" ? pick(words.me, language) : value,
  reported: (value, language) =>
    reportSubjectLabel(value as SubjectKind, language),
  reason: (value, language) =>
    reportReasonLabel(value as ReportReason, language),
  ...Object.fromEntries(
    [
      "category",
      "characteristics",
      "gender",
      "languages",
      "maritalStatus",
      "preferredEmployment",
      "preferredLocations",
      "program",
      "skills",
      "smoker",
      "visibleTattoos",
      "workPreferences",
      "yachtType",
    ].map((name) => [name, translatePhrase]),
  ),
};

/** Days and moments. A date somebody typed into a text stays as it is. */
const datedFacts = /(?:On|At|Expiry|Date)$|^(?:at|since|from|to|dateOfBirth)$/;

type Entry = Record<string, unknown>;

/** Sections whose entries get their words here instead of from the member. */
const worded: Record<string, (entry: Entry, language: Language) => Entry> = {
  documents: (entry, language) => ({
    ...entry,
    name: translatePhrase(String(entry.name), language),
  }),
  jobPosts: (entry, language) => ({
    ...entry,
    title: translatePhrase(String(entry.title), language),
  }),
  jobAlerts: ({ search, since }, language) => ({
    title: jobSearchLabel(String(search), language),
    since,
  }),
  notifications: ({ kind, facts, at, readAt }, language) => {
    const { title, body } = notificationText(
      kind as NotificationKind,
      facts as NotificationFacts,
      language,
    );
    return { title, description: body, at, readAt };
  },
};

/** The fact that names an entry stands above it. */
const headings = [
  "title",
  "person",
  "writtenBy",
  "reported",
  "job",
  "name",
  "task",
  "yacht",
  "workplace",
  "topic",
  "crewId",
];

export function accountCopyPage(
  data: Record<string, unknown>,
  language: Language,
  createdAt: Date,
) {
  const body = Object.keys(sections)
    .map((name) => {
      const content = filled(data[name])
        .filter(isRecord)
        .map((entry) =>
          article(worded[name]?.(entry, language) || entry, language),
        )
        .join("");
      return content
        ? `<section><h2>${html(pick(sections[name], language))}</h2>${content}</section>`
        : "";
    })
    .join("");
  const title = pick(
    ["Your data on BlueDeck", "BlueDeck’teki verileriniz"],
    language,
  );
  const made = pick(["This copy was made on", "Kopyanın tarihi:"], language);

  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${html(title)}</title>
<style>${style}</style>
</head>
<body>
<main>
<header><h1>${html(title)}</h1><p>${html(`${made} ${longMoment(createdAt, language)}`)}</p></header>
${body}
</main>
</body>
</html>
`;
}

/** One entry of a section, such as a yacht; it may hold entries of its own. */
function article(entry: Entry, language: Language): string {
  const heading = headings.find((name) => filled(entry[name]).length);
  const list = Object.keys(facts)
    .filter((name) => name !== heading)
    .map((name) => fact(name, filled(entry[name]), language))
    .join("");
  const title = heading
    ? `<h3>${html(word(heading, entry[heading], language))}</h3>`
    : "";
  return title || list ? `<article>${title}<dl>${list}</dl></article>` : "";
}

function fact(name: string, values: unknown[], language: Language) {
  if (!values.length) return "";
  if (name === "noExpiry" && values[0] === false) return "";
  let content = "";
  if (name === "photo" || name === "file") {
    content = fileLink(String(values[0]));
  } else if (name !== "languages" && values.some(isRecord)) {
    content = values
      .filter(isRecord)
      .map((value) => article(value, language))
      .join("");
  } else {
    content = html(
      values.map((value) => word(name, value, language)).join(", "),
    );
  }
  return content
    ? `<div><dt>${html(pick(facts[name], language))}</dt><dd>${content}</dd></div>`
    : "";
}

function word(name: string, value: unknown, language: Language): string {
  if (typeof value === "boolean") {
    return pick(value ? yesOrNo.yes : yesOrNo.no, language);
  }
  if (isRecord(value)) {
    // A language with its level: English – Fluent
    return [value.name, value.level]
      .filter(Boolean)
      .map((part) => word(name, part, language))
      .join(" – ");
  }
  const text = String(value ?? "").trim();
  if (datedFacts.test(name) && !Number.isNaN(Date.parse(text))) {
    if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
      return longMoment(new Date(text), language);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return longDay(text, language);
  }
  return vocabulary[name]?.(text, language) || text;
}

function countryName(value: string, language: Language) {
  const country = countryOptionFromNationalityValue(value);
  return country ? countryNameForLanguage(country, language) : value;
}

function wordLabel(value: string, language: Language) {
  return isMarketplaceAccountRole(value)
    ? accountType(value, language).name
    : pick(words[value], language) || translatePhrase(value, language);
}

function topicLabel(value: string, language: Language) {
  const labels: Record<string, string> = CONTACT_TOPIC_LABELS[language];
  return labels[value] || value;
}

function longDay(day: string, language: Language) {
  return new Intl.DateTimeFormat(locales[language], {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${day}T12:00:00Z`));
}

function longMoment(moment: Date, language: Language) {
  return new Intl.DateTimeFormat(locales[language], {
    dateStyle: "long",
    timeStyle: "short",
  }).format(moment);
}

function pick(
  text: readonly [en: string, tr: string] | undefined,
  language: Language,
) {
  return text?.[language === "tr" ? 1 : 0] || "";
}

function filled(value: unknown) {
  return (Array.isArray(value) ? value : [value]).filter(
    (entry) => entry !== null && entry !== undefined && entry !== "",
  );
}

/** Pictures that every browser can show. */
const picture = /\.(jpe?g|png|webp|gif|avif)$/i;

function fileLink(path: string) {
  const address = path.split("/").map(encodeURIComponent).join("/");
  const name = html(path.split("/").pop() || path);
  return picture.test(path)
    ? `<a href="${address}"><img src="${address}" alt="${name}" loading="lazy"></a>`
    : `<a href="${address}">${name}</a>`;
}

function html(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function isRecord(value: unknown): value is Entry {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

const style = `
*{box-sizing:border-box}
body{margin:0;background:#f3f7fa;color:#07182d;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:760px;margin:0 auto;padding:32px 20px 64px}
h1{margin:0 0 4px;font-size:28px;line-height:1.2}
h2{margin:36px 0 12px;font-size:20px}
h3{margin:0 0 8px;font-size:16px}
header p{margin:0;color:#5a6e84}
article{margin:0 0 12px;padding:16px 18px;border:1px solid #e4ebf1;border-radius:14px;background:#fff}
dl,dd{margin:0}
dl>div{display:grid;grid-template-columns:minmax(120px,30%) 1fr;gap:4px 16px;padding:6px 0;border-top:1px solid #eef3f7}
dl>div:first-child{border-top:0}
dt{color:#5a6e84}
dd{overflow-wrap:anywhere;white-space:pre-line}
dd article{padding:10px 12px;border-radius:10px;background:#f8fafc}
img{display:block;max-width:220px;max-height:220px;border-radius:10px}
a{color:#0a5bb5}
@media(max-width:520px){dl>div{grid-template-columns:1fr}}
@media print{body{background:#fff}article{break-inside:avoid}}
`.trim();
