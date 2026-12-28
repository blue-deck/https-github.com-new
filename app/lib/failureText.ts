import type { Language } from "./languages";
import { memberApiMessage } from "./memberApi";
import { turkishMessages } from "./turkishMessages";

/** Why something did not work, in the language of the page. */
export function failureText(error: unknown, language: Language) {
  return answerText(memberApiMessage(error), language);
}

/** An answer of the server that was kept, in the language of the page. */
export function answerText(message: string, language: Language): string {
  return language === "tr" && Object.hasOwn(turkishMessages, message)
    ? turkishMessages[message]
    : message;
}
