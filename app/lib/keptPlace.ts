// A page in another language starts anew, because its title and some of its
// texts come ready from the server. Whoever chose it notices nothing of that:
// the page stays where it was, and the pressed button keeps the focus.

let left: { address: string; scroll: number; pressed: string } | null = null;

/** Before the page starts anew. */
export function leavePlace() {
  left = {
    address: window.location.pathname,
    scroll: window.scrollY,
    // The names of the languages are written in their own language.
    pressed: document.activeElement?.getAttribute("lang") ?? "",
  };
}

/** Once it stands again, before anybody sees it. */
export function returnToPlace() {
  const place = left;
  left = null;
  // The answer did not come, and by now somebody is on another page.
  if (place?.address !== window.location.pathname) return;
  window.scrollTo({ top: place.scroll, behavior: "instant" });
  if (!place.pressed) return;
  document
    .querySelector<HTMLElement>(`button[lang="${place.pressed}"]`)
    ?.focus({ preventScroll: true });
}
