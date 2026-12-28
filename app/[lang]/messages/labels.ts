import type { Language } from "../../lib/languages";
import { formatJobListingNumber } from "../../lib/jobPosts";
import type { ConversationOccasion } from "../../lib/messages";
import { positionLabel } from "../../lib/yachtLabels";

/** The other person of a conversation, also when they never told their name. */
export function partnerName(name: string, language: Language) {
  return name || (language === "tr" ? "BlueDeck üyesi" : "BlueDeck member");
}

/** What a conversation is about: "Deckhand #31079" or the name of a yacht. */
export function occasionLabel(
  about: ConversationOccasion | null,
  language: Language,
) {
  if (!about) return "";
  return about.kind === "yacht"
    ? about.name
    : [
        positionLabel(about.title, language) || about.title,
        formatJobListingNumber(about.number),
      ].join(" ");
}

/** Where a captain or an employer can see more about it. */
export function occasionAddress(about: ConversationOccasion | null) {
  if (about?.kind === "job" && about.applicationId) {
    return `/hiring/jobs/${about.id}/applications/${about.applicationId}`;
  }
  return about?.kind === "yacht" && about.own ? `/yachts/${about.id}/crew` : "";
}
