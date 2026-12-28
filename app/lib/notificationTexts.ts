import { formatDay } from "./dates";
import { translatePhrase } from "./i18n";
import type { Language } from "./languages";
import type { NotificationFacts, NotificationKind } from "./notifications";
import { placeLabel } from "./places";
import { positionLabel } from "./yachtLabels";

/** The same words on the page, on the lock screen and in an email. */
export type NotificationText = { title: string; body: string };

type Words = (
  facts: Record<string, string>,
  language: Language,
) => [title: string, body: string];

const texts: Record<NotificationKind, Record<Language, Words>> = {
  application_received: {
    en: ({ name, job }) => ["New application", `${name} applied for ${job}.`],
    tr: ({ name, job }) => [
      "Yeni başvuru",
      `${name}, ${job} ilanına başvurdu.`,
    ],
  },
  application_shared: {
    en: ({ name, job }) => [
      "Joint application",
      `${name} applied for ${job} for both of you.`,
    ],
    tr: ({ name, job }) => [
      "Ortak başvuru",
      `${name}, ${job} ilanına ikiniz adına başvurdu.`,
    ],
  },
  application_decided: {
    en: ({ status, job }) =>
      status === "hired"
        ? ["You are hired", `Your application for ${job} was accepted.`]
        : status === "shortlisted"
          ? ["You are shortlisted", `You are on the shortlist for ${job}.`]
          : [
              "Your application was decided",
              `You were not selected for ${job}.`,
            ],
    tr: ({ status, job }) =>
      status === "hired"
        ? ["İşe alındınız", `${job} başvurunuz kabul edildi.`]
        : status === "shortlisted"
          ? ["Kısa listedesiniz", `${job} ilanı için kısa listeye alındınız.`]
          : ["Başvurunuz sonuçlandı", `${job} başvurunuz olumsuz sonuçlandı.`],
  },
  application_closed: {
    en: ({ job }) => [
      "Job post closed",
      `The post you applied for is no longer online: ${job}.`,
    ],
    tr: ({ job }) => [
      "İlan kapandı",
      `Başvurduğunuz ilan artık yayında değil: ${job}.`,
    ],
  },
  job_ending: {
    // No day: the server does not know in which time zone somebody reads it.
    en: ({ job }) => [
      "Your job post ends soon",
      `${job} stays online for a few more days. You can extend it.`,
    ],
    tr: ({ job }) => [
      "İlanınızın süresi doluyor",
      `${job} ilanınız birkaç gün içinde yayından kalkacak. Süresini uzatabilirsiniz.`,
    ],
  },
  job_ended: {
    en: ({ job }) => ["Your job post has ended", `${job} is no longer online.`],
    tr: ({ job }) => [
      "İlanınızın süresi doldu",
      `${job} ilanınız artık yayında değil.`,
    ],
  },
  job_removed: {
    en: ({ job }) => [
      "Your job post was removed",
      `${job} does not follow the rules of BlueDeck.`,
    ],
    tr: ({ job }) => [
      "İlanınız kaldırıldı",
      `${job} ilanınız BlueDeck kurallarına uymuyor.`,
    ],
  },
  job_match: {
    en: ({ job, location }) => [
      "New job for your search",
      [job, location].filter(Boolean).join(", "),
    ],
    tr: ({ job, location }) => [
      "Aramanıza uygun yeni ilan",
      [job, location].filter(Boolean).join(", "),
    ],
  },
  crew_invited: {
    en: ({ name, yacht, position }) => [
      "Invitation to a yacht",
      position
        ? `${name} invites you to join ${yacht} as ${position}.`
        : `${name} invites you to join ${yacht}.`,
    ],
    tr: ({ name, yacht, position }) => [
      "Yata davet edildiniz",
      position
        ? `${name} sizi mürettebatına davet ediyor: ${yacht}, ${position}.`
        : `${name} sizi mürettebatına davet ediyor: ${yacht}.`,
    ],
  },
  invitation_answered: {
    en: ({ answer, name, yacht }) =>
      answer === "accepted"
        ? ["Invitation accepted", `${name} is now on board: ${yacht}.`]
        : ["Invitation declined", `${name} is not coming on board: ${yacht}.`],
    tr: ({ answer, name, yacht }) =>
      answer === "accepted"
        ? ["Davetiniz kabul edildi", `${name} artık mürettebatta: ${yacht}.`]
        : ["Davetiniz reddedildi", `${name} daveti kabul etmedi: ${yacht}.`],
  },
  crew_left: {
    en: ({ name, yacht }) => ["Crew member left", `${name} left ${yacht}.`],
    tr: ({ name, yacht }) => [
      "Mürettebattan ayrılan var",
      `${name} yattan ayrıldı: ${yacht}.`,
    ],
  },
  crew_removed: {
    en: ({ yacht }) => [
      "Your place on board has ended",
      `You are no longer on the crew of ${yacht}.`,
    ],
    tr: ({ yacht }) => [
      "Yattaki yeriniz sona erdi",
      `Artık mürettebat listesinde değilsiniz: ${yacht}.`,
    ],
  },
  team_invited: {
    en: ({ name }) => [
      "Apply for jobs together",
      `${name} would like to apply for jobs together with you.`,
    ],
    tr: ({ name }) => [
      "Birlikte başvuru daveti",
      `${name} ilanlara sizinle birlikte başvurmak istiyor.`,
    ],
  },
  team_accepted: {
    en: ({ name }) => [
      "Invitation accepted",
      `You and ${name} can now apply for jobs together.`,
    ],
    tr: ({ name }) => [
      "Davetiniz kabul edildi",
      `${name} ile artık birlikte başvurabilirsiniz.`,
    ],
  },
  checklist_assigned: {
    en: ({ title, yacht, day }) => [
      "New checklist",
      `${title}, ${yacht}${day ? `, due ${day}` : ""}`,
    ],
    tr: ({ title, yacht, day }) => [
      "Yeni kontrol listesi",
      `${title}, ${yacht}${day ? `, son gün ${day}` : ""}`,
    ],
  },
  checklist_returned: {
    en: ({ title }) => [
      "Checklist sent back",
      `The captain asks you to look at it again: ${title}.`,
    ],
    tr: ({ title }) => [
      "Kontrol listesi geri geldi",
      `Kaptan yeniden bakmanızı istiyor: ${title}.`,
    ],
  },
  checklist_done: {
    en: ({ name, title }) => ["Checklist completed", `${name}: ${title}`],
    tr: ({ name, title }) => [
      "Kontrol listesi tamamlandı",
      `${name}: ${title}`,
    ],
  },
  checklists_due: {
    en: ({ count }) => [
      "Due today",
      count === "1"
        ? "One checklist has to be finished today."
        : `${count} checklists have to be finished today.`,
    ],
    tr: ({ count }) => [
      "Bugün bitecek işler",
      `Bugün bitmesi gereken ${count} kontrol listeniz var.`,
    ],
  },
  document_expiring: {
    en: ({ document, yacht, day, stage }) => [
      stage === "day" ? "Document expires" : "Document expires soon",
      `${[document, yacht].filter(Boolean).join(", ")}: valid until ${day}.`,
    ],
    tr: ({ document, yacht, day, stage }) => [
      stage === "day"
        ? "Belgenin süresi bitiyor"
        : "Belgenin süresi yaklaşıyor",
      `${[document, yacht].filter(Boolean).join(", ")}: son geçerli gün ${day}.`,
    ],
  },
  profile_hidden: {
    en: () => [
      "Your profile is hidden",
      "Employers do not see it at the moment. Your dashboard says more.",
    ],
    tr: () => [
      "Profiliniz gizlendi",
      "İşverenler şu anda göremiyor. Ayrıntısı panelinizde.",
    ],
  },
  report_received: {
    en: () => ["New report", "A report is waiting for a decision."],
    tr: () => ["Yeni şikâyet", "Karar bekleyen bir şikâyet var."],
  },
  support_message: {
    en: () => ["New support message", "Somebody asked BlueDeck for help."],
    tr: () => ["Yeni destek mesajı", "BlueDeck desteğine bir mesaj geldi."],
  },
};

export function notificationText(
  kind: NotificationKind,
  facts: NotificationFacts,
  language: Language,
): NotificationText {
  const known = texts[kind];
  if (!known) {
    // An entry of a newer version than this page.
    return {
      title: language === "tr" ? "Yeni bildirim" : "New notification",
      body: "",
    };
  }
  const { title: jobTitle, position, location, day, document } = facts;
  const [title, body] = known[language](
    {
      ...Object.fromEntries(
        Object.entries(facts)
          .filter(([, value]) => value != null)
          .map(([name, value]) => [name, String(value)]),
      ),
      name: String(facts.name || "") || unnamed[language],
      job: positionLabel(String(jobTitle || ""), language),
      position: positionLabel(String(position || ""), language),
      location: placeLabel(String(location || ""), language),
      day: day ? formatDay(String(day), language) : "",
      // A certificate has one of the names BlueDeck offers; the captain writes
      // the name of a yacht document.
      document: facts.yacht
        ? String(document || "")
        : translatePhrase(String(document || ""), language),
    },
    language,
  );
  return { title, body };
}

const unnamed: Record<Language, string> = {
  en: "A BlueDeck member",
  tr: "Bir BlueDeck üyesi",
};

/** Whoever wrote, and the last thing they wrote. */
export function messageText(
  conversation: { name: string; text: string },
  language: Language,
): NotificationText {
  return {
    title: conversation.name || unnamed[language],
    body: conversation.text,
  };
}

/** In an email nobody reads somebody else's words by accident. */
export function messagesWaitingText(
  conversation: { name: string; count: number },
  language: Language,
): NotificationText {
  const { count } = conversation;
  const name = conversation.name || unnamed[language];
  return language === "tr"
    ? { title: `${name} size yazdı`, body: `${count} yeni mesaj` }
    : {
        title: `${name} wrote to you`,
        body: count === 1 ? "1 new message" : `${count} new messages`,
      };
}
