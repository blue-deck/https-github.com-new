"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { useLanguage } from "../components/LanguageProvider";
import { Button, ButtonLink } from "../components/ui/Button";
import { Page } from "../components/ui/Page";
import { EmptyState } from "../components/ui/State";
import { noteBrowserError } from "../lib/browserErrors";
import { isMissingPart } from "../lib/missingPart";

const copy = {
  en: {
    title: "This page could not be opened",
    text: "Something went wrong on our side. Please try again. If it keeps happening, write to support.",
    again: "Try again",
    support: "Support",
  },
  tr: {
    title: "Bu sayfa açılamadı",
    text: "Bizim tarafımızda bir sorun oluştu. Lütfen yeniden deneyin. Sorun sürerse desteğe yazın.",
    again: "Yeniden dene",
    support: "Destek",
  },
} as const;

/** Stands in for a page that broke. The header above it goes on working. */
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];

  useEffect(() => {
    noteBrowserError(error);
    // Only now, so that no other page has to carry it along.
    void import("../lib/memberApi")
      .then(({ forgetOldAnswers }) => forgetOldAnswers())
      .catch(() => {});
  }, [error]);

  return (
    <Page width="narrow">
      <div role="alert">
        <EmptyState
          level={1}
          icon={TriangleAlert}
          title={c.title}
          action={
            <>
              <Button tone="primary" onClick={() => tryAgain(error, retry)}>
                {c.again}
              </Button>
              <ButtonLink href="/support">{c.support}</ButtonLink>
            </>
          }
        >
          {c.text}
        </EmptyState>
      </div>
    </Page>
  );
}

function tryAgain(error: unknown, retry: () => void) {
  // A part of the program that did not arrive is asked for only once. Mostly
  // BlueDeck was renewed while the page was open.
  if (isMissingPart(error)) window.location.reload();
  else retry();
}
