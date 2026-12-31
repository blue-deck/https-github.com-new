"use client";

import { Compass } from "lucide-react";
import { useSignedInUser } from "../lib/signedInUser";
import { useLanguage } from "./LanguageProvider";
import { ButtonLink } from "./ui/Button";
import { Page } from "./ui/Page";
import { EmptyState } from "./ui/State";

const copy = {
  en: {
    title: "This page was not found",
    text: "The address may be wrong, or the page has been removed.",
    home: "Go to the home page",
    dashboard: "Go to the dashboard",
  },
  tr: {
    title: "Bu sayfa bulunamadı",
    text: "Adres yanlış olabilir veya sayfa kaldırılmış olabilir.",
    home: "Ana sayfaya git",
    dashboard: "Panele git",
  },
} as const;

/** Says that there is nothing here and shows the way on. */
export function NotFoundPage() {
  const { language } = useLanguage();
  const signedIn = Boolean(useSignedInUser());
  const c = copy[language];
  return (
    <Page width="narrow">
      <EmptyState
        level={1}
        icon={Compass}
        title={c.title}
        action={
          <ButtonLink tone="primary" href={signedIn ? "/dashboard" : "/"}>
            {signedIn ? c.dashboard : c.home}
          </ButtonLink>
        }
      >
        {c.text}
      </EmptyState>
    </Page>
  );
}
