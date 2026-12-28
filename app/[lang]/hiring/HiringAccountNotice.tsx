"use client";

import { BriefcaseBusiness } from "lucide-react";
import { useLanguage } from "../../components/LanguageProvider";
import { ButtonLink } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/State";

const copy = {
  en: {
    title: "Captains and yacht companies post jobs here",
    text: "With your crew account you can browse the open positions and apply.",
    jobs: "Browse jobs",
    applications: "My applications",
  },
  tr: {
    title: "İş ilanlarını kaptanlar ve yat şirketleri verir",
    text: "Mürettebat hesabınızla açık pozisyonlara bakıp başvurabilirsiniz.",
    jobs: "İlanlara bak",
    applications: "Başvurularım",
  },
};

/** What a crew account sees where job posts are written. */
export function HiringAccountNotice() {
  const c = copy[useLanguage().language];
  return (
    <EmptyState
      icon={BriefcaseBusiness}
      title={c.title}
      action={
        <>
          <ButtonLink href="/jobs" tone="primary">
            {c.jobs}
          </ButtonLink>
          <ButtonLink href="/portal/applications">{c.applications}</ButtonLink>
        </>
      }
    >
      {c.text}
    </EmptyState>
  );
}
