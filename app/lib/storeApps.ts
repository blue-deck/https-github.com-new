import { memberPages } from "./memberPages";

/**
 * What Apple and Google know the apps by (see mobile/). None of it is secret:
 * it tells every phone which app belongs to this site.
 */

/** The name of the app in both stores; it can never change. */
export const appId = "app.bluedeck";

/** The number of BlueDeck's Apple account; empty until there is one. */
export const appleTeamId: string = "";

/** Who signs the Android app, as SHA-256 fingerprints; Google shows them. */
export const androidCertificates: readonly string[] = [];

/** With one of these a link opens in the app, everything else in a browser. */
export const appPages = [
  ...memberPages.filter((page) => page !== "/admin"),
  "/auth/confirm",
  "/forgot-password",
  "/invitations",
  "/login",
  "/reset-password",
  "/signup",
] as const;
