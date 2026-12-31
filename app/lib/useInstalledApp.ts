"use client";

import { useSyncExternalStore } from "react";
import { isInstalledApp } from "./deviceKind";

/** As long as a page is open it stays in the app, or in the browser. */
const neverChanges = () => () => {};

/** True once the page knows that it was opened as an app. */
export function useInstalledApp() {
  return useSyncExternalStore(neverChanges, isInstalledApp, () => false);
}
