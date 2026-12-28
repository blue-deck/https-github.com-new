// Remembers the member's language on this device. Reading never writes, so
// opening a page in the background cannot reset an earlier choice.

import { languageCookie } from "./languageAddresses";
import { defaultLanguage, isLanguage, type Language } from "./languages";

const languageStorageKey = "bluedeck.language";

const listeners = new Set<() => void>();

// Keeps the choice for this visit when the browser blocks storage.
let chosenLanguage: Language | null = null;

/** The chosen language, otherwise the one the page came in. */
export function readLanguage(): Language {
  const shown = document.documentElement.lang;
  return readChosenLanguage() ?? (isLanguage(shown) ? shown : defaultLanguage);
}

/** Only what somebody has chosen here, not what the browser suggests. */
export function readChosenLanguage(): Language | null {
  try {
    const saved = window.localStorage.getItem(languageStorageKey);
    if (isLanguage(saved)) return saved;
  } catch {
    // Storage can be blocked; the page still has a language of its own.
  }
  return chosenLanguage;
}

export function saveLanguage(language: Language) {
  chosenLanguage = language;
  try {
    window.localStorage.setItem(languageStorageKey, language);
  } catch {
    // The choice still applies until this tab is closed.
  }
  askForLanguage(language);
  for (const listener of listeners) listener();
}

/**
 * Asks for the chosen language again when the browser has forgotten the
 * cookie. True when this page came without knowing it and the next ones do.
 */
export function remindOfLanguage() {
  const language = readChosenLanguage();
  if (!language || isAskedFor(language)) return false;
  askForLanguage(language);
  return isAskedFor(language);
}

function isAskedFor(language: Language) {
  return document.cookie.split("; ").includes(`${languageCookie}=${language}`);
}

/** The next pages come ready in this language. */
function askForLanguage(language: Language) {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${languageCookie}=${language}; path=/; max-age=31536000; samesite=lax${secure}`;
  // Safari keeps this for a week only, unless it comes from the server.
  fetch("/api/language", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language }),
    keepalive: true,
  }).catch(() => {});
}

/** Also follows a change made in another tab. */
export function subscribeLanguage(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === languageStorageKey) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
