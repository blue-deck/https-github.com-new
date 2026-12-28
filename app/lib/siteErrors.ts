// What BlueDeck writes down when something breaks: where it was and what broke,
// never for whom. A browser cleans its report before it sends it. The server
// cleans it once more, because anybody can send anything.

import { sitePath } from "./languageAddresses";

export type SiteErrorReport = {
  /** The kind of page, or the part of the server. */
  place: string;
  message: string;
  /** The way through the program, or what the database said. */
  detail: string;
  /** The version of BlueDeck it happened in. */
  build: string;
};

/** What the administrators read. */
export type SiteError = SiteErrorReport & {
  id: string;
  side: "browser" | "server";
  times: number;
  firstAt: string;
  lastAt: string;
};

const messageLimit = 500;
const stepLimit = 12;
/** Anybody can send a long text that takes for ever to search through. */
const readLimit = 2_000;

/** "/yachts/6f0c.../crew" becomes "/yachts/…/crew". */
export function errorPlace(path: string) {
  const [pathname] = path.split(/[?#]/, 1);
  return (
    // Every page is there once in each language: /[lang]/yachts/[id].
    sitePath(pathname.replace(/^\/\[lang\](?=\/|$)/, ""))
      .split("/")
      .slice(0, 12)
      .map((part) => (isKnownWord(part) ? part : "…"))
      .join("/")
      .slice(0, 200) || "/"
  );
}

/** Words of an address, but no numbers, names, keys and Crew IDs. */
function isKnownWord(part: string) {
  return (
    part === "" ||
    // The way Next.js writes "any yacht": /yachts/[id].
    /^\[[.\w]{1,40}\]$/.test(part) ||
    (/^[a-z][a-z-]{0,79}$/.test(part) && !/^[a-f]{8}$/.test(part))
  );
}

/**
 * The words of a program without what may have come from a member: addresses,
 * ids, numbers and everything quoted, except the names of columns and the like.
 */
export function errorText(text: string) {
  return (
    withoutJson(text.slice(0, readLimit).replace(/\s+/g, " "))
      .replace(/[a-z][\w+.-]*:\/\/\S+|\/_next\/\S+/gi, "…")
      .replace(/[^\s"'<>()]+@[^\s"'<>()]+/g, "…")
      .replace(
        /((?:column|constraint|function|index|policy|property|relation|role|schema|table|trigger|type|view) )?["“][^"”]*["”]/gi,
        (quoted, kind) => (kind ? quoted : '"…"'),
      )
      .replace(/[\w-]{10,}/g, (word) => (/\d.*\d/.test(word) ? "…" : word))
      .replace(/\+?\d[\d ().-]{6,}\d/g, "…")
      // The same missing file would otherwise count as many faults.
      .replace(/\bmodule \d+/g, "module …")
      .trim()
      .slice(0, messageLimit)
  );
}

/** Text that should have been JSON is quoted with all the quotes in it. */
function withoutJson(text: string) {
  const start = text.indexOf('"');
  const end = text.lastIndexOf('"');
  return text.includes("JSON") && start < end
    ? `${text.slice(0, start)}"…"${text.slice(end + 1)}`
    : text;
}

/**
 * The last steps of the program as "name (file:line:column)". Chrome and the
 * server write "at name (file:1:23)", Safari and Firefox "name@file:1:23".
 */
export function errorSteps(stack: string) {
  const steps: string[] = [];
  for (const line of stack.split("\n", 60)) {
    const step = line
      .trim()
      .slice(0, 500)
      .match(
        /^(?:at )?(?:async )?(?:(.*?)(?: \(|@(?=\w+:\/\/)))?([^\s()]+):(\d+):(\d+)\)?$/,
      );
    if (!step) continue;
    const [, name = "", address, row, column] = step;
    // A script within a page goes by the address of the page: whose it is
    // stays out of here.
    const [file] = address.match(/[^/?#]{1,100}\.[cm]?[jt]sx?(?=[?#]|$)/) || [];
    if (!file) continue;
    const place = `${file}:${row}:${column}`;
    steps.push(
      /^[\w$.<>/[\] -]{1,80}$/.test(name) ? `${name} (${place})` : place,
    );
    if (steps.length === stepLimit) break;
  }
  return steps;
}

const browsers: [string, RegExp][] = [
  ["Edge", /Edg(?:e|A|iOS)?\/(\d+)/],
  ["Opera", /OPR\/(\d+)/],
  ["Samsung Internet", /SamsungBrowser\/(\d+)/],
  ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
  ["Chrome", /(?:Chrome|CriOS)\/(\d+)/],
  ["Safari", /Version\/(\d+)/],
];
const systems = ["iPhone", "iPad", "Android", "Windows", "Mac", "Linux"];

/** Many faults meet one kind of browser only: "Safari 18, iPhone". */
export function browserName(userAgent: string) {
  const system = systems.find((name) => userAgent.includes(name));
  for (const [name, version] of browsers) {
    const found = userAgent.match(version);
    if (found)
      return [`${name} ${found[1]}`, system].filter(Boolean).join(", ");
  }
  return ["Another browser", system].filter(Boolean).join(", ");
}

/** The programs of search engines open pages too; nobody meets their faults. */
export function isRobot(userAgent: string) {
  return /bot|crawl|spider|headless|lighthouse/i.test(userAgent);
}
