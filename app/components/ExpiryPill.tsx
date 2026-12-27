"use client";

import { TriangleAlert } from "lucide-react";
import { formatShortDay } from "../lib/dates";
import { expiryState } from "../lib/expiryAlerts";
import { useLanguage } from "./LanguageProvider";
import { Pill } from "./ui/Card";

/** Until when a paper is valid; it stands out before that day comes. */
export function ExpiryPill({ date }: { date: string | null }) {
  const { language } = useLanguage();
  const day = formatShortDay(date, language);
  if (!day) return null;
  const state = expiryState(date);
  if (state === "expired") {
    return (
      <Pill tone="danger" icon={TriangleAlert}>
        {language === "tr" ? `Süresi doldu · ${day}` : `Expired · ${day}`}
      </Pill>
    );
  }
  return <Pill tone={state === "soon" ? "warning" : "neutral"}>{day}</Pill>;
}
