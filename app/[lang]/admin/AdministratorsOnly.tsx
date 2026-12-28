"use client";

import { LockKeyhole } from "lucide-react";
import { useLanguage } from "../../components/LanguageProvider";
import { EmptyState } from "../../components/ui/State";

const copy = {
  en: "This page is for BlueDeck administrators",
  tr: "Bu sayfa BlueDeck yöneticileri içindir",
} as const;

/** What everybody else finds on a page of the administration. */
export function AdministratorsOnly() {
  return <EmptyState icon={LockKeyhole} title={copy[useLanguage().language]} />;
}
