// Looks at pages with Safari's own engine, which every iPhone uses:
//   npm run safari -- [http://localhost:3000] [/jobs /support …]
// It reports what a page complains about, what sticks out at the side, and
// windows whose content or buttons cannot be seen. Pictures of all this are
// kept in node_modules/.cache/bluedeck/safari.

import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { openSafari, reachable } from "./engine.mjs";

const [site = "https://www.bluedeck.app"] = process.argv
  .slice(2)
  .filter((word) => /^https?:/.test(word));
const wanted = process.argv.slice(2).filter((word) => word.startsWith("/"));
const paths = wanted.length
  ? wanted
  : [
      "/",
      "/jobs",
      "/find-crew",
      "/login",
      "/signup/crew",
      "/forgot-password",
      "/support",
      "/blog",
      "/yacht-os",
      "/about",
      "/privacy",
      "/account-deletion",
    ];
const sizes = [
  [390, 844],
  [1280, 860],
];

const pictures = fileURLToPath(
  new URL("../../node_modules/.cache/bluedeck/safari/", import.meta.url),
);
mkdirSync(pictures, { recursive: true });

const pause = (time) => new Promise((resolve) => setTimeout(resolve, time));

// Runs in the page.
const buttons = `[...document.querySelectorAll("header button, main button")]
  .filter((button) => !button.disabled && button.getClientRects().length)
  .filter((button) => button.type !== "submit" && !button.role)`;
const readPage = `
  const wide = document.documentElement.scrollWidth - innerWidth;
  return {
    problems: [
      ...(wide > 0 ? ["sticks out by " + wide + " px"] : []),
      ...(document.querySelector("h1") ? [] : ["has no headline"]),
    ],
    buttons: ${buttons}.length,
  };`;
const readWindow = (index) => `
  const button = ${buttons}[${index}];
  const name = (button?.ariaLabel || button?.innerText || "").trim();
  button?.click();
  await new Promise((resolve) => setTimeout(resolve, 600));
  const opened = [...document.querySelectorAll("dialog[open]")].at(-1);
  if (!opened) return null;
  const area = opened.getBoundingClientRect();
  // The middle of a window scrolls, the window itself never has to.
  const isCut = opened.scrollHeight > opened.clientHeight + 1;
  const hidden = [...opened.querySelectorAll("button, input, select, textarea")]
    .filter((part) => part.getClientRects().length)
    .filter((part) => {
      part.scrollIntoView({ block: "nearest" });
      const { left, top, width, height } = part.getBoundingClientRect();
      const above = document.elementFromPoint(left + width / 2, top + height / 2);
      return !above || !(part.contains(above) || above.closest("label, div")?.contains(part));
    });
  return {
    name,
    problems: [
      ...(hidden.length ? [hidden.length + " of its parts cannot be seen"] : []),
      ...(isCut ? ["is lower than what is in it"] : []),
      ...(area.bottom > innerHeight + 1 || area.top < -1 ? ["is higher than the screen"] : []),
      ...(opened.scrollWidth > opened.clientWidth + 1 ? ["sticks out at the side"] : []),
    ],
  };`;

const door = await reachable(site);
const page = await openSafari();
let windows = 0;
let problems = 0;
const report = async (where, found) => {
  // Safari's engine has no service worker outside of Safari itself.
  const said = (await page.said()).filter((line) => !/offline/i.test(line));
  for (const problem of [...found, ...said]) {
    problems += 1;
    console.log(`${where}: ${problem}`);
  }
};

for (const [width, height] of sizes) {
  await page.resize(width, height);
  for (const path of paths) {
    const where = `${width} ${path}`;
    const file = `${pictures}${width}${path.replaceAll("/", "-")}`;
    const visit = async () => {
      await page.open(door.site + path);
      await pause(900);
    };
    await visit();
    const seen = await page.run(readPage);
    await page.picture(`${file}.png`);
    await report(where, seen.problems);
    for (let index = 0; index < seen.buttons; index += 1) {
      const opened = await page.run(readWindow(index)).catch(() => null);
      if (opened) {
        windows += 1;
        await page.picture(`${file}-${index}.png`);
        await report(`${where} [${opened.name}]`, opened.problems);
      }
      await visit();
    }
  }
}
page.close();
door.close();
console.log(
  `${paths.length} pages and ${windows} windows in two sizes: ${problems || "no"} problems`,
);
process.exit(problems ? 1 : 0);
