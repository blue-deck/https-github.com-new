import { serviceLabel } from "./careTexts";
import { formatDay } from "./dates";
import { translatePhrase } from "./i18n";
import type { Language } from "./languages";
import type { NotificationFacts, NotificationKind } from "./notifications";
import { positionLabel } from "./yachtLabels";

/** The same words on the page, on the lock screen and in an email. */
export type NotificationText = { title: string; body: string };

type Words = (
  facts: Record<string, string>,
  language: Language,
) => [title: string, body: string];

const texts: Record<NotificationKind, Record<Language, Words>> = {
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
  work_reported: {
    en: ({ name, title, yacht }) => [
      `New on the work list of ${yacht}`,
      `${name}: ${title}`,
    ],
    tr: ({ name, title, yacht }) => [
      `${yacht} iş listesine yeni kayıt`,
      `${name}: ${title}`,
    ],
  },
  work_urgent: {
    en: ({ name, title, yacht }) => [`Urgent: ${title}`, `${name}, ${yacht}`],
    tr: ({ name, title, yacht }) => [`Acil: ${title}`, `${name}, ${yacht}`],
  },
  work_assigned: {
    en: ({ title, yacht, day }) => [
      "Work for you",
      `${title}, ${yacht}${day ? `, due ${day}` : ""}`,
    ],
    tr: ({ title, yacht, day }) => [
      "Size bir iş verildi",
      `${title}, ${yacht}${day ? `, son gün ${day}` : ""}`,
    ],
  },
  work_noted: {
    en: ({ name, title, text }) => [`Note: ${title}`, `${name}: ${text}`],
    tr: ({ name, title, text }) => [`Not: ${title}`, `${name}: ${text}`],
  },
  work_done: {
    en: ({ name, title }) => ["Work finished", `${name}: ${title}`],
    tr: ({ name, title }) => ["İş bitti", `${name}: ${title}`],
  },
  work_due: {
    en: ({ title, yacht }) => ["Work due today", `${title}, ${yacht}`],
    tr: ({ title, yacht }) => [
      "Bugün bitmesi gereken iş",
      `${title}, ${yacht}`,
    ],
  },
  maintenance_due: {
    en: ({ title, equipment, count, late, yacht }) => {
      const first = `${equipment}: ${serviceLabel(title, "en")}`;
      return Number(count) > 1
        ? ["Maintenance is due", `${yacht}, ${count} services. ${first}`]
        : [
            Number(late) ? "A service is late" : "A service is due soon",
            `${first}, ${yacht}`,
          ];
    },
    tr: ({ title, equipment, count, late, yacht }) => {
      const first = `${equipment}: ${serviceLabel(title, "tr")}`;
      return Number(count) > 1
        ? ["Bakım zamanı geldi", `${yacht}, ${count} bakım. ${first}`]
        : [
            Number(late) ? "Bir bakım gecikti" : "Bakım zamanı yaklaşıyor",
            `${first}, ${yacht}`,
          ];
    },
  },
  stock_expiring: {
    en: ({ item, count, day, yacht }) => [
      "Use-by date is near",
      Number(count) > 1
        ? `${yacht}: ${item} and ${Number(count) - 1} more, the first by ${day}.`
        : `${yacht}: ${item}, by ${day}.`,
    ],
    tr: ({ item, count, day, yacht }) => [
      "Son kullanma tarihi yaklaşıyor",
      Number(count) > 1
        ? `${yacht}: ${item} ve ${Number(count) - 1} kalem daha; ilki ${day}.`
        : `${yacht}: ${item}, son gün ${day}.`,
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
  const { position, day, document } = facts;
  const [title, body] = known[language](
    {
      ...Object.fromEntries(
        Object.entries(facts)
          .filter(([, value]) => value != null)
          .map(([name, value]) => [name, String(value)]),
      ),
      name: String(facts.name || "") || unnamed[language],
      position: positionLabel(String(position || ""), language),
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
