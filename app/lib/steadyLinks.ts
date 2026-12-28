// Private links change with every request. Using the first one for as long as
// it works keeps a photo on the screen when its page is brought up to date.
const links = new Map<string, { link: string; until: number }>();
const longestUse = 45 * 60 * 1_000;
/** A photo that is shown now may be opened again in a while. */
const margin = 15 * 60 * 1_000;

/** The link under which this file was shown last, while that one works. */
export function steadyLink(link: string) {
  // The access key of a private link follows the question mark.
  const [file, key] = link.split("?");
  if (!key) return link;
  const known = links.get(file);
  if (known?.link === link) return link;
  if (known && Date.now() < known.until) return known.link;
  links.set(file, {
    link,
    // One that was kept from an earlier visit may have ended already.
    until: Math.min(Date.now() + longestUse, endOf(key) - margin),
  });
  return link;
}

/** The photo did not come under this link. The next one takes its place. */
export function giveUpLink(link: string) {
  const known = links.get(link.split("?")[0]);
  if (known?.link === link) known.until = 0;
}

/** When a signed link ends stands in its token. */
function endOf(key: string) {
  try {
    const token = new URLSearchParams(key).get("token") || "";
    const facts = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return Number(JSON.parse(atob(facts)).exp) * 1_000 || Infinity;
  } catch {
    return Infinity;
  }
}
