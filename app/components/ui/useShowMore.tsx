"use client";

import { useState, type ReactNode } from "react";
import { useLanguage } from "../LanguageProvider";
import { Button } from "./Button";

/** Shows a long list in steps, so that a page stays quick and short. */
export function useShowMore<T>(items: readonly T[], step = 30) {
  const { language } = useLanguage();
  const [count, setCount] = useState(step);
  const hidden = items.length - count;
  const more: ReactNode =
    hidden > 0 ? (
      <Button tone="quiet" wide onClick={() => setCount(count + step)}>
        {language === "tr"
          ? `${Math.min(step, hidden)} tane daha göster`
          : `Show ${Math.min(step, hidden)} more`}
      </Button>
    ) : null;
  return { shown: items.slice(0, count), more };
}
