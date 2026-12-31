import type { AreaName } from "../../components/site/areas";
import type { AccountOverview } from "../../lib/accountOverview";
import type { AdminOverview } from "../../lib/adminReports";
import type { Language } from "../../lib/languages";
import type { UnreadOverview } from "../../lib/notifications";

const copy = {
  en: {
    yachts: {
      about: "Everything on board",
      none: "No yacht yet",
      many: (count: number) => `${count} yachts`,
    },
    tasks: {
      about: "Checklists and work for you",
      none: "Nothing to do right now",
      some: "Checklists and work for you",
      toDo: (count: number) => `${count} to do`,
    },
    profile: {
      about: "Your details and certificates",
      complete: "Complete profile",
      part: (percent: number) => `${percent}% complete`,
    },
    cv: { about: "Ready to print or to save as a PDF" },
    messages: {
      about: "Your conversations",
      none: "No new messages",
      unread: "You have unread messages",
    },
    administration: {
      about: "Reports, messages and the blog",
      none: "Nothing is waiting",
      reports: (count: number) =>
        count === 1 ? "1 report" : `${count} reports`,
      messages: (count: number) =>
        count === 1 ? "1 message" : `${count} messages`,
      errors: (count: number) =>
        count === 1 ? "1 site error" : `${count} site errors`,
    },
    fresh: (count: number) => `${count} new`,
  },
  tr: {
    yachts: {
      about: "Yatta olan her şey",
      none: "Henüz yat yok",
      many: (count: number) => `${count} yat`,
    },
    tasks: {
      about: "Size verilen listeler ve işler",
      none: "Şu anda yapılacak yok",
      some: "Size verilen listeler ve işler",
      toDo: (count: number) => `${count} yapılacak`,
    },
    profile: {
      about: "Bilgileriniz ve sertifikalarınız",
      complete: "Eksiksiz profil",
      part: (percent: number) => `%${percent} tamamlandı`,
    },
    cv: { about: "Yazdırmaya ve PDF olarak indirmeye hazır" },
    messages: {
      about: "Yazışmalarınız",
      none: "Yeni mesaj yok",
      unread: "Okunmamış mesajınız var",
    },
    administration: {
      about: "Şikâyetler, mesajlar ve blog",
      none: "Bekleyen bir şey yok",
      reports: (count: number) => `${count} şikâyet`,
      messages: (count: number) => `${count} mesaj`,
      errors: (count: number) => `${count} site hatası`,
    },
    fresh: (count: number) => `${count} yeni`,
  },
} as const;

export type AreaState = {
  /** What there is, in a few words. */
  text: string;
  /** What waits for the member, for example "2 new". */
  waits?: string;
};

/** What was loaded: undefined while nobody knows, null when it was refused. */
export type Known = {
  overview: AccountOverview | null | undefined;
  unread: UnreadOverview | null | undefined;
  administration: AdminOverview | null | undefined;
};

/**
 * What an area says about itself on the dashboard. Without an answer it tells
 * what it is for; undefined means that the answer is still on its way.
 */
export function areaState(
  name: AreaName,
  { overview, unread, administration }: Known,
  language: Language,
): AreaState | undefined {
  const c = copy[language];
  switch (name) {
    case "yachts":
      return say(overview && overview.yachts, c.yachts.about, (names) => ({
        text: named(names, c.yachts.many) || c.yachts.none,
      }));
    case "tasks":
      return say(overview && overview.toDo, c.tasks.about, (toDo) => ({
        text: toDo ? c.tasks.some : c.tasks.none,
        waits: toDo ? c.tasks.toDo(toDo) : undefined,
      }));
    case "profile":
      return say(overview && overview.profile, c.profile.about, (profile) => ({
        text: profile.complete
          ? c.profile.complete
          : c.profile.part(profile.completion),
      }));
    case "cv":
      return { text: c.cv.about };
    case "messages":
      return say(unread, c.messages.about, ({ conversations }) => ({
        text: conversations ? c.messages.unread : c.messages.none,
        waits: conversations ? c.fresh(conversations) : undefined,
      }));
    case "administration":
      return say(
        administration,
        c.administration.about,
        ({ reports, messages, siteErrors }) => ({
          text: siteErrors
            ? c.administration.errors(siteErrors)
            : reports || messages
              ? c.administration.about
              : c.administration.none,
          // A report cannot wait; a message can.
          waits: reports
            ? c.administration.reports(reports)
            : messages
              ? c.administration.messages(messages)
              : undefined,
        }),
      );
    default:
      return { text: "" };
  }
}

function say<T>(
  part: T | null | undefined,
  about: string,
  words: (part: T) => AreaState,
): AreaState | undefined {
  if (part === undefined) return undefined;
  return part === null ? { text: about } : words(part);
}

/** Two names have room; more are counted. */
function named(names: readonly string[], many: (count: number) => string) {
  const known = names.filter(Boolean);
  return names.length > 2 || known.length < names.length
    ? many(names.length)
    : known.join(", ");
}
