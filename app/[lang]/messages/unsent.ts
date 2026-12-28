import { isOwnDevice } from "../../lib/ownDevice";
import { readPersistedSupabaseBrowserSession } from "../../lib/supabase";

/**
 * What somebody has written but not sent yet stays on their own device, so
 * that it is still there when BlueDeck opens anew. It goes when they sign out.
 */
const prefix = "bluedeck.unsent.";

/** The stored session itself is asked: it is gone the moment they sign out. */
function placeOf(userId: string) {
  const { userId: signedIn } = readPersistedSupabaseBrowserSession();
  return userId && userId === signedIn && isOwnDevice()
    ? `${prefix}${userId}.`
    : null;
}

export type UnsentText = { conversationId: string; name: string; text: string };

/** Keeps a text under its name; an empty one is forgotten. */
export function keepUnsent(
  userId: string,
  { conversationId, name, text }: UnsentText,
) {
  try {
    const place = placeOf(userId);
    if (!place) return;
    const address = `${place}${conversationId}.${name}`;
    if (text) window.localStorage.setItem(address, text);
    else window.localStorage.removeItem(address);
  } catch {
    // Then it only stays in the memory of this page.
  }
}

export function keptUnsent(userId: string): UnsentText[] {
  try {
    const place = placeOf(userId);
    if (!place) return [];
    return Object.keys(window.localStorage)
      .filter((address) => address.startsWith(place))
      .map((address) => {
        const [conversationId, name] = address.slice(place.length).split(".");
        const text = window.localStorage.getItem(address) || "";
        return { conversationId, name, text };
      });
  } catch {
    return [];
  }
}

/** Another window has kept or forgotten something. */
export function watchUnsent(listener: () => void) {
  window.addEventListener("storage", ({ key }) => {
    if (key?.startsWith(prefix)) listener();
  });
}

/** Deletes what belongs to nobody who is signed in here. */
export function tidyUnsent(userId: string) {
  try {
    const place = placeOf(userId);
    for (const address of Object.keys(window.localStorage)) {
      if (!address.startsWith(prefix)) continue;
      if (!place || !address.startsWith(place)) {
        window.localStorage.removeItem(address);
      }
    }
  } catch {
    // Nothing was kept either.
  }
}
