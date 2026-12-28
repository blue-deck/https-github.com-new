"use client";

import { Anchor, Building2, Sailboat, ShipWheel } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "../../components/LanguageProvider";
import { SignInPage } from "../../components/signin/SignInPage";
import { Card, Row, Rows } from "../../components/ui/Card";
import { accountType } from "../../lib/accountTypes";
import {
  marketplaceAccountRoles,
  type MarketplaceAccountRole,
} from "../../lib/marketplaceCapabilities";
import { keepingNextPage, useNextPage } from "../../lib/signIn";

const copy = {
  en: {
    title: "Create your account",
    text: "Choose what fits you. You can change it later in the settings.",
    haveAccount: "Already have an account?",
    login: "Log in",
  },
  tr: {
    title: "Hesap açın",
    text: "Size uyan türü seçin. Sonradan ayarlardan değiştirebilirsiniz.",
    haveAccount: "Hesabınız var mı?",
    login: "Giriş yapın",
  },
} as const;

const icons: Record<MarketplaceAccountRole, typeof Anchor> = {
  crew: Anchor,
  captain: ShipWheel,
  owner: Sailboat,
  management: Building2,
};

export function ChooseAccountType() {
  const { language } = useLanguage();
  const c = copy[language];
  const next = useNextPage();
  return (
    <SignInPage
      forGuests
      title={c.title}
      description={c.text}
      below={
        <>
          {c.haveAccount}{" "}
          <Link href={keepingNextPage("/login", next)}>{c.login}</Link>
        </>
      }
    >
      <Card>
        <Rows>
          {marketplaceAccountRoles.map((role) => {
            const type = accountType(role, language);
            return (
              <Row
                key={role}
                href={keepingNextPage(`/signup/${role}`, next)}
                icon={icons[role]}
                title={type.name}
                detail={type.summary}
              />
            );
          })}
        </Rows>
      </Card>
    </SignInPage>
  );
}
