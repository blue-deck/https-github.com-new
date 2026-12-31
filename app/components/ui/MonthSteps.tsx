"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatMonth } from "../../lib/dates";
import { useLanguage } from "../LanguageProvider";
import { IconButton } from "./Button";
import styles from "./ui.module.css";

/** One month after the other: ‹ December 2026 › */
export function MonthSteps({
  month,
  first,
  last,
  onChange,
}: {
  /** YYYY-MM */
  month: string;
  /** There is nothing before this month. */
  first: string | null;
  last: string;
  onChange: (month: string) => void;
}) {
  const { language } = useLanguage();
  const tr = language === "tr";
  return (
    <div className={styles.monthSteps}>
      <IconButton
        icon={ChevronLeft}
        label={tr ? "Önceki ay" : "Previous month"}
        disabled={month <= (first || last)}
        onClick={() => onChange(monthBeside(month, -1))}
      />
      <strong aria-live="polite">{formatMonth(month, language)}</strong>
      <IconButton
        icon={ChevronRight}
        label={tr ? "Sonraki ay" : "Next month"}
        disabled={month >= last}
        onClick={() => onChange(monthBeside(month, 1))}
      />
    </div>
  );
}

export function monthBeside(month: string, step: -1 | 1) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + step, 1))
    .toISOString()
    .slice(0, 7);
}
