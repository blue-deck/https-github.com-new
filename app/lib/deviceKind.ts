import { isInApp } from "./appShell";

/** What kind of device this is, for the few things that differ. */
export function isIPhoneOrIPad() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // An iPad says that it is a Mac.
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

export function isAndroid() {
  return navigator.userAgent.includes("Android");
}

/** BlueDeck was opened from the home screen, not in a browser. */
export function isInstalledApp() {
  return isInApp() || window.matchMedia("(display-mode: standalone)").matches;
}
