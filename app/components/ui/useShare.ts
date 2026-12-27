"use client";

import { useCopy } from "./useCopy";

/** Opens the share sheet of the device; where there is none, copies the link. */
export function useShare() {
  const { copied, copy } = useCopy();

  async function share({ title, path }: { title: string; path: string }) {
    const url = new URL(path, window.location.origin).href;
    if (!navigator.share) return copy(url);
    try {
      await navigator.share({ title, url });
    } catch (error) {
      // Closing the sheet is an answer, not a problem.
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy(url);
    }
  }

  return { copied, share };
}
