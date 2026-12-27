// Private links change with every request. Using the first one for as long as
// it works keeps a photo on the screen when its page is brought up to date.
const links = new Map<string, { link: string; since: number }>();
const usableMilliseconds = 45 * 60 * 1000;

/** The link under which this file was shown last, while that one works. */
export function steadyLink(link: string) {
  // The access key of a private link follows the question mark.
  const [file, key] = link.split("?");
  if (!key) return link;
  const known = links.get(file);
  if (known && Date.now() - known.since < usableMilliseconds) return known.link;
  links.set(file, { link, since: Date.now() });
  return link;
}
