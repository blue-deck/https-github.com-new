import { isInstalledApp } from "./deviceKind";

/**
 * Whether this phone or computer belongs to the member alone. BlueDeck stays
 * signed in there. On a shared computer it signs out after two hours without
 * use (see WebSessionInactivityGuard).
 */
const keptUnder = "bluedeck.own-device";

export function isOwnDevice() {
  const chosen = readChoice();
  return chosen ? chosen === "yes" : isPhoneOrApp();
}

/** What the member said here, until they sign out. */
export function chooseOwnDevice(own: boolean) {
  try {
    window.localStorage.setItem(keptUnder, own ? "yes" : "no");
  } catch {
    // Without storage the kind of the device decides.
  }
}

export function forgetOwnDevice() {
  try {
    window.localStorage.removeItem(keptUnder);
  } catch {
    // Nothing was kept either.
  }
}

function readChoice() {
  try {
    return window.localStorage.getItem(keptUnder);
  } catch {
    return null;
  }
}

/** Nobody shares these with the rest of the crew. */
function isPhoneOrApp() {
  return (
    isInstalledApp() ||
    window.matchMedia("(hover: none) and (pointer: coarse)").matches
  );
}
