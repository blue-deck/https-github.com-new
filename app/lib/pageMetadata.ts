import type { Metadata } from "next";
import { defaultLanguage, isLanguage, type Language } from "./languages";

/** What Next.js hands to every page below app/[lang]. */
export type PageParams<More extends object = object> = {
  params: Promise<{ lang: string } & More>;
};

/** The language the page is being prepared in. */
export async function languageOf({ params }: PageParams): Promise<Language> {
  const { lang } = await params;
  return isLanguage(lang) ? lang : defaultLanguage;
}

type Words = { title: string; description: string };

/** BlueDeck itself: the home page, and what a page without own words says. */
export const siteWords: Record<Language, Words> = {
  en: {
    title: "BlueDeck | Yacht jobs, crew and yacht management",
    description:
      "Find jobs on yachts, hire professional crew and run your yacht, all in one place.",
  },
  tr: {
    title: "BlueDeck | Yat işleri, mürettebat ve yat yönetimi",
    description:
      "Yatlarda iş bulun, profesyonel mürettebat bulun ve yatınızı yönetin. Hepsi tek yerde.",
  },
};

/** A public page: how it stands in search results and in shared links. */
export function publicPage(
  path: string,
  words: Record<Language, Words>,
  more: Metadata = {},
) {
  return async (page: PageParams): Promise<Metadata> => {
    const language = await languageOf(page);
    return { ...publicMetadata(path, language, words[language]), ...more };
  };
}

export function publicMetadata(
  path: string,
  language: Language,
  { title, description }: Words,
): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: "BlueDeck",
      type: "website",
      locale: language === "tr" ? "tr_TR" : "en_GB",
      images: ["/og.png"],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/og.png"],
    },
  };
}

/** A page for members: no search engine, and links from it leave no trace. */
export function memberPage(title: Record<Language, string>) {
  return async (page: PageParams): Promise<Metadata> => ({
    title: `${title[await languageOf(page)]} | BlueDeck`,
    referrer: "no-referrer",
    robots: { index: false, follow: false },
  });
}

/**
 * A page with an id shows the same frame for everybody and asks for its
 * content itself. It is prepared when somebody opens it for the first time.
 */
export function onFirstVisit() {
  return [];
}
