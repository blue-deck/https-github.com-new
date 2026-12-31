// What the phone or computer itself shows about BlueDeck: the number on the
// app and the notifications that are still on the screen.

import { askApp, isInApp } from "./appShell";

/** Where a tap on a notification leads: the page knows how it was opened. */
export const openedFromNews = "#news";

export function showNewsCount(count: number) {
  if (isInApp()) void askApp("count", { count }).catch(() => {});
  if (!("setAppBadge" in navigator)) return;
  const shown = count
    ? navigator.setAppBadge(count)
    : navigator.clearAppBadge();
  // Not every device allows it, and nothing depends on it.
  shown.catch(() => {});
}

/** Takes away what has been seen: about one page, or everything. */
export async function clearShownNews(page?: string) {
  try {
    if (isInApp()) await askApp("clear", { link: page || "" });
    const registration = await navigator.serviceWorker?.getRegistration();
    for (const shown of (await registration?.getNotifications()) || []) {
      if (!page || shown.data?.link === page) shown.close();
    }
  } catch {
    // They stay until somebody wipes them away.
  }
}

/**
 * After signing out nothing about this person stays on the screen and nothing
 * more arrives, even when the server does not hear of it. The next login of
 * the same person begins it again (see devicePush.ts).
 */
export async function endDeviceNews() {
  showNewsCount(0);
  const tooLong = new Promise<void>((resolve) => setTimeout(resolve, 1_500));
  await Promise.race([Promise.all([clearShownNews(), unsubscribe()]), tooLong]);
}

async function unsubscribe() {
  try {
    if (isInApp()) await askApp("forget");
    const registration = await navigator.serviceWorker?.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    await subscription?.unsubscribe();
  } catch {
    // Without a session the server sends nothing either.
  }
}
