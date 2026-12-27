// What the phone or computer itself shows about BlueDeck: the number on the
// app and the notifications that are still on the screen.

export function showNewsCount(count: number) {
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
    const registration = await navigator.serviceWorker?.getRegistration();
    for (const shown of (await registration?.getNotifications()) || []) {
      if (!page || shown.data?.link === page) shown.close();
    }
  } catch {
    // They stay until somebody wipes them away.
  }
}
