"use client";

import { FileQuestion } from "lucide-react";
import { useLanguage } from "../../../components/LanguageProvider";
import { ButtonLink } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/State";

const copy = {
  en: {
    title: "This job post does not exist",
    text: "It may have been deleted, or it belongs to another account.",
    back: "My job posts",
  },
  tr: {
    title: "Böyle bir ilan yok",
    text: "Silinmiş ya da başka bir hesaba ait olabilir.",
    back: "İlanlarım",
  },
};

export function JobPostMissing() {
  const c = copy[useLanguage().language];
  return (
    <EmptyState
      icon={FileQuestion}
      title={c.title}
      action={
        <ButtonLink href="/hiring" tone="primary">
          {c.back}
        </ButtonLink>
      }
    >
      {c.text}
    </EmptyState>
  );
}
