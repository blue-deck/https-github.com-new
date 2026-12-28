"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { Language } from "../lib/languages";
import { leavePlace, returnToPlace } from "../lib/keptPlace";
import {
  readChosenLanguage,
  remindOfLanguage,
  saveLanguage,
  subscribeLanguage,
} from "../lib/languageStore";
import { useSitePath } from "../lib/useSitePath";

type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

/**
 * A page arrives in one language. It changes by itself only when somebody has
 * chosen the other one and the page could not know: on a page this device has
 * kept, or in another tab.
 */
export function LanguageProvider({
  pageLanguage,
  children,
}: {
  pageLanguage: Language;
  children: ReactNode;
}) {
  const pathname = useSitePath();
  const language = useSyncExternalStore(
    subscribeLanguage,
    () => readChosenLanguage() ?? pageLanguage,
    () => pageLanguage,
  );
  useServerTexts(pageLanguage, pathname);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage: saveLanguage,
    }),
    [language],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

/**
 * The title and the texts of public pages come ready from the server. When
 * they came in another language than the chosen one, they are asked for anew.
 */
function useServerTexts(pageLanguage: Language, pathname: string) {
  const router = useRouter();
  const written = useWrittenText(pathname);
  const shown = useRef(pathname);
  useLayoutEffect(returnToPlace, []);

  useEffect(() => {
    const askAnew = () => {
      const chosen = readChosenLanguage() ?? pageLanguage;
      // The page starts anew for it. Somebody who is writing would lose that,
      // and a kept page would only come back as it is.
      if (chosen === pageLanguage || written.current || !navigator.onLine) {
        return;
      }
      leavePlace();
      router.refresh();
    };
    const wasForgotten = remindOfLanguage();
    if (wasForgotten || shown.current !== pathname) askAnew();
    shown.current = pathname;
    return subscribeLanguage(askAnew);
  }, [pageLanguage, pathname, router, written]);
}

/** Whether there is something written on this page that must not get lost. */
function useWrittenText(pathname: string) {
  const written = useRef(false);
  useEffect(() => {
    // Also what was there before the program: typed early, or by the browser.
    written.current = [
      ...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input, textarea",
      ),
    ].some((field) => !isChoice(field) && field.value !== field.defaultValue);
    const note = ({ target }: Event) => {
      if (!isChoice(target)) written.current = true;
    };
    document.addEventListener("input", note, true);
    return () => document.removeEventListener("input", note, true);
  }, [pathname]);
  return written;
}

/** A box is ticked again quickly, and its value says nothing. */
function isChoice(field: EventTarget | null) {
  return (
    field instanceof HTMLInputElement &&
    (field.type === "radio" || field.type === "checkbox")
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }

  return context;
}
