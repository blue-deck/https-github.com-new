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
import {
  translatePhrase,
  translations,
  type Language,
  type TranslationKey,
} from "../lib/i18n";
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
  t: (key: TranslationKey) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);
const originalTextNodes = new WeakMap<Text, string>();
const supportedLanguages: Language[] = ["en", "tr"];
const translatableAttributes = ["aria-label", "placeholder", "title", "alt"] as const;
const originalAttributes = new WeakMap<Element, Partial<Record<(typeof translatableAttributes)[number], string>>>();

function normalizePhrase(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function translateMaybeWithPrefix(text: string, language: Language) {
  const direct = translatePhrase(text, language);
  if (direct !== text) return direct;

  const normalized = normalizePhrase(text);
  if (normalized !== text) {
    const normalizedTranslation = translatePhrase(normalized, language);
    if (normalizedTranslation !== normalized) return normalizedTranslation;
  }

  const prefixMatch = normalized.match(/^([^:]+:)(\s*)(.*)$/);
  if (!prefixMatch) return text;

  const [, prefix, space, rest] = prefixMatch;
  const translatedPrefix = translatePhrase(prefix, language);
  const translatedPrefixWithoutColon = translatePhrase(prefix.slice(0, -1), language);

  if (translatedPrefix !== prefix) return `${translatedPrefix}${space}${rest}`;
  if (translatedPrefixWithoutColon !== prefix.slice(0, -1)) {
    return `${translatedPrefixWithoutColon}:${space}${rest}`;
  }

  return text;
}

function isStoredOriginalCurrent(current: string, storedOriginal: string) {
  const normalizedCurrent = normalizePhrase(current);
  const normalizedOriginal = normalizePhrase(storedOriginal);
  const translatedOriginals = supportedLanguages.map((supportedLanguage) =>
    normalizePhrase(translateMaybeWithPrefix(normalizedOriginal, supportedLanguage)),
  );

  return (
    normalizedCurrent === normalizedOriginal ||
    translatedOriginals.includes(normalizedCurrent)
  );
}

function translateElementAttributes(language: Language) {
  const elements = document.body.querySelectorAll<HTMLElement>(
    translatableAttributes.map((attribute) => `[${attribute}]`).join(","),
  );

  elements.forEach((element) => {
    if (element.closest("script, style, code, pre, [data-i18n-ignore]")) return;

    const stored = originalAttributes.get(element) || {};

    translatableAttributes.forEach((attribute) => {
      const current = element.getAttribute(attribute);
      if (!current) return;

      const storedOriginal = stored[attribute];
      const original =
        storedOriginal && isStoredOriginalCurrent(current, storedOriginal)
          ? storedOriginal
          : current;
      stored[attribute] = original;

      const trimmedOriginal = normalizePhrase(original);
      const translated = translateMaybeWithPrefix(trimmedOriginal, language);
      const nextValue = translated === trimmedOriginal ? original : translated;
      if (current !== nextValue) {
        element.setAttribute(attribute, nextValue);
      }
    });

    originalAttributes.set(element, stored);
  });
}

function translateVisibleText(language: Language) {
  const root = document.body;
  if (!root) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      const text = node.textContent?.trim();

      if (!parent || !text) return NodeFilter.FILTER_REJECT;
      if (
        parent.closest(
          "script, style, textarea, input, code, pre, [data-i18n-ignore]",
        )
      ) {
        return NodeFilter.FILTER_REJECT;
      }

      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const nodes: Text[] = [];
  while (walker.nextNode()) {
    nodes.push(walker.currentNode as Text);
  }

  for (const node of nodes) {
    const current = node.textContent || "";
    const storedOriginal = originalTextNodes.get(node);
    const original =
      storedOriginal && isStoredOriginalCurrent(current, storedOriginal)
        ? storedOriginal
        : current;
    const trimmedOriginal = normalizePhrase(original);
    const translated = translateMaybeWithPrefix(trimmedOriginal, language);

    originalTextNodes.set(node, original);

    if (translated === trimmedOriginal) {
      if (current !== original) {
        node.textContent = original;
      }
      continue;
    }

    const leading = original.match(/^\s*/)?.[0] || "";
    const trailing = original.match(/\s*$/)?.[0] || "";
    const nextText = `${leading}${translated}${trailing}`;
    if (current !== nextText) {
      node.textContent = nextText;
    }
  }

  translateElementAttributes(language);
}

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

  useEffect(() => {
    translateVisibleText(language);
    const initialFrame = window.requestAnimationFrame(() => {
      translateVisibleText(language);
    });

    let frame = 0;
    const observer = new MutationObserver(() => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        translateVisibleText(language);
      });
    });

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: [...translatableAttributes],
      childList: true,
      characterData: true,
      subtree: true,
    });

    return () => {
      window.cancelAnimationFrame(initialFrame);
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [language, pathname]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage: saveLanguage,
      t: (key) => translations[language][key] || translations.en[key],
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
    ].some((field) => field.value !== field.defaultValue);
    const note = ({ target }: Event) => {
      const isChoice =
        target instanceof HTMLInputElement &&
        (target.type === "radio" || target.type === "checkbox");
      if (!isChoice) written.current = true;
    };
    document.addEventListener("input", note, true);
    return () => document.removeEventListener("input", note, true);
  }, [pathname]);
  return written;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }

  return context;
}
