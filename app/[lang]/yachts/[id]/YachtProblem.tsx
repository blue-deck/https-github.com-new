"use client";

import { LockKeyhole, Ship } from "lucide-react";
import { useLanguage } from "../../../components/LanguageProvider";
import { ButtonLink } from "../../../components/ui/Button";
import { EmptyState, ErrorState } from "../../../components/ui/State";
import type { MemberApiError } from "../../../lib/memberApi";

const copy = {
  en: {
    captainTitle: "This area is for the captain",
    captainHelp:
      "If you work on this yacht, your tasks and checklists are in My Deck.",
    openMyDeck: "Open My Deck",
    missingTitle: "Yacht not found",
    missingHelp: "This yacht does not exist or has been deleted.",
    myYachts: "My yachts",
  },
  tr: {
    captainTitle: "Bu bölüm kaptana ait",
    captainHelp:
      "Bu yatta çalışıyorsanız görevleriniz ve kontrol listeleriniz Güvertem sayfasında.",
    openMyDeck: "Güvertem’i aç",
    missingTitle: "Yat bulunamadı",
    missingHelp: "Böyle bir yat yok ya da silinmiş.",
    myYachts: "Yatlarım",
  },
} as const;

/** Why a yacht page cannot be shown, and where to go instead. */
export function YachtProblem({
  error,
  onRetry,
}: {
  error: MemberApiError;
  onRetry: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  if (error.status === 403) {
    return (
      <EmptyState
        icon={LockKeyhole}
        level={1}
        title={c.captainTitle}
        action={
          <ButtonLink tone="primary" href="/crew/tasks">
            {c.openMyDeck}
          </ButtonLink>
        }
      >
        {c.captainHelp}
      </EmptyState>
    );
  }
  if (error.status === 404) {
    return (
      <EmptyState
        icon={Ship}
        level={1}
        title={c.missingTitle}
        action={
          <ButtonLink tone="primary" href="/yachts">
            {c.myYachts}
          </ButtonLink>
        }
      >
        {c.missingHelp}
      </EmptyState>
    );
  }
  return <ErrorState onRetry={onRetry} />;
}
