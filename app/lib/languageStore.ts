// Remembers the member's language on this device. Reading never writes, so
// opening a page in the background cannot reset an earlier choice.

import { defaultLanguage, isLanguage, languageStorageKey, type Language } from "./i18n";

const listeners = new Set<() => void>();

// Keeps the choice for this visit when the browser blocks storage.
let chosenLanguage: Language | null = null;

export function readLanguage(): Language {
  const chosen = readChosenLanguage();
  if (chosen) return chosen;
  return window.navigator.language.toLowerCase().startsWith("tr")
    ? "tr"
    : defaultLanguage;
}

/** Only what somebody has chosen here, not what the browser suggests. */
export function readChosenLanguage(): Language | null {
  try {
    const saved = window.localStorage.getItem(languageStorageKey);
    if (isLanguage(saved)) return saved;
  } catch {
    // Storage can be blocked; the browser's own language still applies.
  }
  return chosenLanguage;
}

/** Pages are prepared in the default language before the browser takes over. */
export function readServerLanguage(): Language {
  return defaultLanguage;
}

export function saveLanguage(language: Language) {
  chosenLanguage = language;
  try {
    window.localStorage.setItem(languageStorageKey, language);
  } catch {
    // The choice still applies until this tab is closed.
  }
  for (const listener of listeners) listener();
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
