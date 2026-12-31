import type { Language } from "../../lib/languages";
import type { ConversationOccasion } from "../../lib/messages";

/** The other person of a conversation, also when they never told their name. */
export function partnerName(name: string, language: Language) {
  return name || (language === "tr" ? "BlueDeck üyesi" : "BlueDeck member");
}

/** The yacht a conversation is about, "" without one. */
export function occasionLabel(about: ConversationOccasion | null) {
  return about?.kind === "yacht" ? about.name : "";
}

/** Where a captain can see more about it. */
export function occasionAddress(about: ConversationOccasion | null) {
  return about?.kind === "yacht" && about.own ? `/yachts/${about.id}/crew` : "";
}
