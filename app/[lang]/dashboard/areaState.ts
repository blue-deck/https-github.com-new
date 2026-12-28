import { crewAvailabilityLabel } from "../../components/crewProfileTexts";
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
    jobPosts: {
      about: "Your posts and who applied",
      none: "No job post online",
      online: (count: number) =>
        count === 1 ? "1 job post online" : `${count} job posts online`,
    },
    deck: {
      about: "Checklists and documents",
      none: "Not on a yacht yet",
      toDo: (count: number) => `${count} to do`,
    },
    profile: {
      about: "Your details and your CV",
      complete: "Complete profile",
      part: (percent: number) => `${percent}% complete`,
    },
    photos: {
      about: "The photos on your profile",
      none: "Add your first photo",
      some: (count: number) => (count === 1 ? "1 photo" : `${count} photos`),
    },
    applications: {
      about: "Applications and saved job posts",
      none: "Nothing in progress",
      running: (count: number) => `${count} in progress`,
    },
    team: {
      none: "Apply for jobs together",
      many: (count: number) => `${count} people`,
      requests: (count: number) =>
        count === 1 ? "1 request" : `${count} requests`,
    },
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
      about: "Ekip, kontrol listeleri ve belgeler",
      none: "İlk yatınızı ekleyin",
      many: (count: number) => `${count} yat`,
    },
    jobPosts: {
      about: "İlanlarınız ve başvuranlar",
      none: "Yayında ilan yok",
      online: (count: number) => `${count} ilan yayında`,
    },
    deck: {
      about: "Kontrol listeleri ve belgeler",
      none: "Henüz bir yatta değilsiniz",
      toDo: (count: number) => `${count} yapılacak`,
    },
    profile: {
      about: "Bilgileriniz ve CV’niz",
      complete: "Eksiksiz profil",
      part: (percent: number) => `%${percent} tamamlandı`,
    },
    photos: {
      about: "Profilinizdeki fotoğraflar",
      none: "İlk fotoğrafınızı ekleyin",
      some: (count: number) => `${count} fotoğraf`,
    },
    applications: {
      about: "Başvurular ve kaydedilen ilanlar",
      none: "Süren başvurunuz yok",
      running: (count: number) => `${count} başvuru sürüyor`,
    },
    team: {
      none: "İlanlara birlikte başvurun",
      many: (count: number) => `${count} kişi`,
      requests: (count: number) => `${count} istek`,
    },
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
    case "jobPosts":
      return say(
        overview && overview.jobPosts,
        c.jobPosts.about,
        ({ online, fresh }) => ({
          text: online ? c.jobPosts.online(online) : c.jobPosts.none,
          waits: fresh ? c.fresh(fresh) : undefined,
        }),
      );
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
        text: together(
          crewAvailabilityLabel(profile.availability, language),
          profile.complete
            ? c.profile.complete
            : c.profile.part(profile.completion),
        ),
      }));
    case "photos":
      return say(overview && overview.photos, c.photos.about, (count) => ({
        text: count ? c.photos.some(count) : c.photos.none,
      }));
    case "applications":
      return say(
        overview && overview.applications,
        c.applications.about,
        (count) => ({
          text: count ? c.applications.running(count) : c.applications.none,
        }),
      );
    case "team":
      return say(
        overview && overview.team,
        c.team.none,
        ({ names, requests }) => ({
          text: named(names, c.team.many) || c.team.none,
          waits: requests.length ? c.team.requests(requests.length) : undefined,
        }),
      );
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
