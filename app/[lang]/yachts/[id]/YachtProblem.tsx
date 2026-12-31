"use client";

import { LockKeyhole, Ship } from "lucide-react";
import { useParams } from "next/navigation";
import { useLanguage } from "../../../components/LanguageProvider";
import { ButtonLink } from "../../../components/ui/Button";
import { EmptyState, ErrorState } from "../../../components/ui/State";
import type { MemberApiError } from "../../../lib/memberApi";

const copy = {
  en: {
    captainTitle: "This area is for the captain",
    captainHelp:
      "The captain takes care of this part. Everything else about the yacht is open to you.",
    toYacht: "Back to the yacht",
    missingTitle: "Yacht not found",
    missingHelp: "This yacht does not exist or has been deleted.",
    myYachts: "My yachts",
  },
  tr: {
    captainTitle: "Bu bölüm kaptana ait",
    captainHelp:
      "Bu bölümle kaptan ilgilenir. Yatın diğer bölümleri size açık.",
    toYacht: "Yata dön",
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
  const yachtId = String(useParams()?.id || "");
  if (error.status === 403) {
    return (
      <EmptyState
        icon={LockKeyhole}
        level={1}
        title={c.captainTitle}
        action={
          <ButtonLink tone="primary" href={`/yachts/${yachtId}`}>
            {c.toYacht}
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
