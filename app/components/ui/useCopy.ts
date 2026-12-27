"use client";

import { useEffect, useState } from "react";
import { notify } from "../../lib/feedback";
import { useLanguage } from "../LanguageProvider";

/** Copies a text; `copied` stays true for a moment so a button can say so. */
export function useCopy() {
  const { language } = useLanguage();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2_500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      notify.error(
        language === "tr"
          ? "Kopyalanamadı. Tarayıcınız izin vermiyor."
          : "This could not be copied. Your browser does not allow it.",
      );
    }
  }

  return { copied, copy };
}
