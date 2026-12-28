"use client";

import { FileQuestion } from "lucide-react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { ButtonLink } from "../../../../components/ui/Button";
import {
  EmptyState,
  ErrorState,
  Loading,
} from "../../../../components/ui/State";
import type { MemberData } from "../../../../lib/memberApi";
import { AdministratorsOnly } from "../../AdministratorsOnly";

const copy = {
  en: {
    title: "This article does not exist",
    text: "It may have been deleted.",
    back: "All articles",
  },
  tr: {
    title: "Böyle bir yazı yok",
    text: "Silinmiş olabilir.",
    back: "Bütün yazılar",
  },
} as const;

/** What stands in the place of an article that is not here, or not yet. */
export function NoArticle({
  error,
  reload,
}: Pick<MemberData<unknown>, "error" | "reload">) {
  const c = copy[useLanguage().language];
  if (!error) return <Loading rows={5} />;
  if (error.status === 403) return <AdministratorsOnly />;
  if (error.status !== 404) return <ErrorState onRetry={() => void reload()} />;
  return (
    <EmptyState
      icon={FileQuestion}
      title={c.title}
      action={
        <ButtonLink href="/admin/blog" tone="primary">
          {c.back}
        </ButtonLink>
      }
    >
      {c.text}
    </EmptyState>
  );
}
