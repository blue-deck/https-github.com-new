import type { AreaName } from "../../components/site/areas";
import type { AccountOverview } from "../../lib/accountOverview";
import type { AdminOverview } from "../../lib/adminReports";
import type { Language } from "../../lib/languages";
import type { UnreadOverview } from "../../lib/notifications";
import { positionLabel } from "../../lib/yachtLabels";

const copy = {
  en: {
    yachts: {
      about: "Crew, checklists and documents",
      none: "Add your first yacht",
      many: (count: number) => `${count} yachts`,
    },
    deck: {
      about: "Checklists and documents",
      none: "Not on a yacht yet",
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
      about: "Mürettebat, kontrol listeleri ve belgeler",
      none: "İlk yatınızı ekleyin",
      many: (count: number) => `${count} yat`,
    },
    deck: {
      about: "Kontrol listeleri ve belgeler",
      none: "Henüz bir yatta değilsiniz",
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
    case "deck":
      return say(
        overview && overview.deck,
        c.deck.about,
        ({ yachts, toDo }) => ({
          text:
            yachts.length === 1
              ? together(
                  yachts[0].name,
                  positionLabel(yachts[0].position, language),
                )
              : named(
                  yachts.map((yacht) => yacht.name),
                  c.yachts.many,
                ) || c.deck.none,
          waits: toDo ? c.deck.toDo(toDo) : undefined,
        }),
      );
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

function together(...parts: string[]) {
  return parts.filter(Boolean).join(" · ");
}
