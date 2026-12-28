import type { Language } from "./languages";
import { turkishWords } from "./turkishWords";

/**
 * Something members choose from a list, such as a position or a skill, in the
 * language of the page. Words BlueDeck does not know stay as they are.
 */
export function translatePhrase(word: string, language: Language): string {
  return language === "tr" && Object.hasOwn(turkishWords, word)
    ? turkishWords[word]
    : word;
}
