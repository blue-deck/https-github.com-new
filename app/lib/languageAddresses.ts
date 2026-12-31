import { defaultLanguage, languages } from "./languages";

// Every page is prepared once in each language, as /en/about and /tr/about.
// These addresses stay inside: a visitor only knows /about, and the hosting
// answers with the page in their language before any program has to start.

/** Remembers a choice, so that the next page comes in the right language. */
export const languageCookie = "language";

const codes = `(?:${languages.map(({ code }) => code).join("|")})`;
/** What is no page: programs, files, and the inner addresses themselves. */
const apart = `(?:api|_next|${codes})(?:/|$)`;

const chosen = (value: string) =>
  ({ type: "cookie", key: languageCookie, value }) as const;
const turkishBrowser = {
  type: "header",
  key: "accept-language",
  value: "[Tt][Rr](?:[-,;].*)?",
} as const;

/** The first language somebody named, otherwise the one of their browser. */
const answers = [
  { language: "tr", has: [chosen("tr")] },
  { language: "en", has: [chosen("en")] },
  { language: "tr", has: [turkishBrowser], missing: [chosen(codes)] },
  { language: "en", missing: [chosen(codes), turkishBrowser] },
];

export function languageRewrites() {
  return {
    beforeFiles: answers.flatMap(({ language, ...when }) => [
      { source: "/", destination: `/${language}`, ...when },
      {
        source: `/:path((?!${apart}|.*\\.).+)`,
        destination: `/${language}/:path`,
        ...when,
      },
    ]),
    // An address like /old.html that turned out to be no file.
    afterFiles: [
      {
        source: `/:path((?!${apart}).+)`,
        destination: `/${defaultLanguage}/:path`,
      },
    ],
    fallback: [],
  };
}

/** Somebody who got hold of an inner address is led to the one for everybody. */
export function languageRedirects() {
  const language = `:language(${languages.map(({ code }) => code).join("|")})`;
  return [
    { source: `/${language}`, destination: "/", permanent: false },
    {
      source: `/${language}/:path+`,
      destination: "/:path+",
      permanent: false,
    },
  ];
}

const innerPart = new RegExp(`^/${codes}(?=/|$)`);

/** The address as a visitor sees it, also while a page is being prepared. */
export function sitePath(path: string | null) {
  return path?.replace(innerPart, "") || "/";
}
