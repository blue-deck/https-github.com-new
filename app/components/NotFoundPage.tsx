"use client";

import { BriefcaseBusiness, Compass, UserRound } from "lucide-react";
import { useSignedInUser } from "../lib/signedInUser";
import { useLanguage } from "./LanguageProvider";
import { ButtonLink } from "./ui/Button";
import { Page } from "./ui/Page";
import { EmptyState } from "./ui/State";

const copy = {
  en: {
    page: {
      title: "This page was not found",
      text: "The address may be wrong, or the page has been removed.",
      action: "Go to the home page",
    },
    job: {
      title: "This job post is no longer online",
      text: "It was closed or has expired.",
      action: "See all jobs",
    },
    profile: {
      title: "This profile is not visible",
      text: "The member may have hidden or deleted it.",
      action: "Find crew",
    },
    dashboard: "Go to the dashboard",
  },
  tr: {
    page: {
      title: "Bu sayfa bulunamadı",
      text: "Adres yanlış olabilir veya sayfa kaldırılmış olabilir.",
      action: "Ana sayfaya git",
    },
    job: {
      title: "Bu ilan artık yayında değil",
      text: "İlan kapatılmış ya da süresi dolmuş.",
      action: "Tüm ilanları gör",
    },
    profile: {
      title: "Bu profil görünmüyor",
      text: "Üye profilini gizlemiş veya silmiş olabilir.",
      action: "Mürettebat bul",
    },
    dashboard: "Panele git",
  },
} as const;

const kinds = {
  page: { icon: Compass, href: "/" },
  job: { icon: BriefcaseBusiness, href: "/jobs" },
  profile: { icon: UserRound, href: "/find-crew" },
};

/** Says what is missing and shows the way on. */
export function NotFoundPage({ kind = "page" }: { kind?: keyof typeof kinds }) {
  const { language } = useLanguage();
  const signedIn = Boolean(useSignedInUser());
  const c = copy[language];
  const toDashboard = kind === "page" && signedIn;

  return (
    <Page width="narrow">
      <EmptyState
        level={1}
        icon={kinds[kind].icon}
        title={c[kind].title}
        action={
          <ButtonLink
            tone="primary"
            href={toDashboard ? "/dashboard" : kinds[kind].href}
          >
            {toDashboard ? c.dashboard : c[kind].action}
          </ButtonLink>
        }
      >
        {c[kind].text}
      </EmptyState>
    </Page>
  );
}
