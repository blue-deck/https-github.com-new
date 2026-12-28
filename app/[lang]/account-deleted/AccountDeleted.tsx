"use client";

import { CircleCheck } from "lucide-react";
import { useLanguage } from "../../components/LanguageProvider";
import { ButtonLink } from "../../components/ui/Button";
import { Page } from "../../components/ui/Page";
import { EmptyState } from "../../components/ui/State";

const copy = {
  en: {
    title: "Your account was deleted",
    text: "Your details are gone from BlueDeck. The files of your photos and documents follow within minutes. Thank you for having been with us; you are always welcome to come back.",
    home: "Go to the home page",
  },
  tr: {
    title: "Hesabınız silindi",
    text: "Bilgileriniz BlueDeck’ten silindi. Fotoğraf ve belge dosyalarınız da birkaç dakika içinde silinir. Bizimle olduğunuz için teşekkür ederiz; dilediğiniz zaman yeniden katılabilirsiniz.",
    home: "Ana sayfaya git",
  },
} as const;

/** Where every tab goes after its account was deleted. */
export function AccountDeleted() {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <Page width="narrow">
      <EmptyState
        icon={CircleCheck}
        level={1}
        title={c.title}
        action={
          <ButtonLink href="/" tone="primary">
            {c.home}
          </ButtonLink>
        }
      >
        {c.text}
      </EmptyState>
    </Page>
  );
}
