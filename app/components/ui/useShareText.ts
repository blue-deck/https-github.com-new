"use client";

import { useCopy } from "./useCopy";

/**
 * Hands a text on: a phone opens its share sheet, every other device copies
 * it; `copied` stays true for a moment so a button can say so.
 */
export function useShareText() {
  const { copied, copy } = useCopy();
  async function share(title: string, text: string) {
    if ("share" in navigator && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, text });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    await copy(text);
  }
  return { copied, share };
}
