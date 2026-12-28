import { readdirSync } from "node:fs";

const app = new URL("../../app/[lang]/", import.meta.url);

/** The addresses of all pages, such as "/jobs" and "/jobs/[id]". */
export const pageAddresses = readdirSync(app, { recursive: true })
  .filter((path) => /(^|\/)page\.tsx$/.test(path))
  // Every address nobody knows leads there.
  .filter((path) => !path.startsWith("[...address]/"))
  .map(
    (path) =>
      `/${path
        .split("/")
        .slice(0, -1)
        // A folder in round brackets does not appear in the address.
        .filter((folder) => !folder.startsWith("("))
        .join("/")}`,
  )
  .sort();

/** Whether a link leads to a page of the site, or to a place on its own. */
export function pageExists(link) {
  const wanted = link.split(/[?#]/)[0].split("/");
  if (link.startsWith("#")) return true;
  return pageAddresses.some((address) => {
    const known = address.split("/");
    return (
      known.length === wanted.length &&
      known.every((part, index) =>
        part.startsWith("[") ? wanted[index] : part === wanted[index],
      )
    );
  });
}
