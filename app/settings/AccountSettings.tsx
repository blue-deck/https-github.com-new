"use client";

import { BadgeCheck, KeyRound, Mail, UserRound } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../components/LanguageProvider";
import { Card, CardBody, Pill, Row, Rows } from "../components/ui/Card";
import { Segments } from "../components/ui/Form";
import { Page, PageHeader, Stack } from "../components/ui/Page";
import { ErrorState, Loading } from "../components/ui/State";
import type { AccountSettings as Account } from "../lib/accountSettings";
import { accountType } from "../lib/accountTypes";
import { languages, translatePhrase } from "../lib/i18n";
import { canUseCrewWorkspace } from "../lib/marketplaceCapabilities";
import { memberApiMessage, useMemberData } from "../lib/memberApi";
import { supabase } from "../lib/supabase";
import { positionLabel } from "../lib/yachtLabels";
import { AccountTypeDialog } from "./AccountTypeDialog";
import { EmailDialog } from "./EmailDialog";
import { NameDialog } from "./NameDialog";
import { PasswordDialog } from "./PasswordDialog";

const copy = {
  en: {
    dashboard: "Dashboard",
    title: "Settings",
    account: "Account",
    name: "Name and surname",
    email: "E-mail address",
    waiting: "Confirm the new address",
    type: "Account type",
    language: "Language",
    security: "Security",
    password: "Password",
    change: "Change password",
  },
  tr: {
    dashboard: "Panel",
    title: "Ayarlar",
    account: "Hesap",
    name: "Ad ve soyad",
    email: "E-posta adresi",
    waiting: "Yeni adresi onaylayın",
    type: "Hesap türü",
    language: "Dil",
    security: "Güvenlik",
    password: "Şifre",
    change: "Şifreyi değiştir",
  },
} as const;

export function AccountSettings() {
  const { language, setLanguage } = useLanguage();
  const c = copy[language];
  const { data, error, loading, reload } =
    useMemberData<Account>("/api/account");
  const [open, setOpen] = useState<"name" | "email" | "type" | "password">();
  const close = () => setOpen(undefined);

  /** The new state for this page, and for everything that reads the session. */
  function changed() {
    void reload();
    void supabase.auth.refreshSession();
  }

  return (
    <Page width="narrow" busy={loading}>
      <PageHeader
        title={c.title}
        back={{ href: "/dashboard", label: c.dashboard }}
      />
      {data ? (
        <Stack>
          <Card title={c.account}>
            <Rows>
              <Row
                icon={UserRound}
                title={c.name}
                detail={data.name || "–"}
                onClick={() => setOpen("name")}
              />
              <Row
                icon={Mail}
                title={c.email}
                detail={data.email}
                trailing={
                  data.newEmail ? <Pill tone="warning">{c.waiting}</Pill> : null
                }
                onClick={() => setOpen("email")}
              />
              <Row
                icon={BadgeCheck}
                title={c.type}
                detail={[
                  accountType(data.role, language).name,
                  positionLabel(data.position, language),
                ]
                  .filter(
                    (part, index, all) => part && all.indexOf(part) === index,
                  )
                  .join(" · ")}
                onClick={() => setOpen("type")}
              />
            </Rows>
          </Card>

          <Card title={c.language}>
            <CardBody>
              <Segments
                label={c.language}
                options={languages.map((item) => ({
                  value: item.code,
                  label: item.name,
                }))}
                value={language}
                onChange={setLanguage}
              />
            </CardBody>
          </Card>

          <Card title={c.security}>
            <Rows>
              <Row
                icon={KeyRound}
                title={c.password}
                detail={c.change}
                onClick={() => setOpen("password")}
              />
            </Rows>
          </Card>
        </Stack>
      ) : error ? (
        <ErrorState
          message={translatePhrase(memberApiMessage(error), language)}
          onRetry={() => void reload()}
        />
      ) : (
        <Loading rows={5} />
      )}

      {data && open === "name" ? (
        <NameDialog
          name={data.name}
          hasProfile={canUseCrewWorkspace(data.role)}
          onClose={close}
          onChanged={changed}
        />
      ) : null}
      {data && open === "email" ? (
        <EmailDialog
          email={data.email}
          waiting={data.newEmail}
          onClose={close}
          onChanged={() => void reload()}
        />
      ) : null}
      {data && open === "type" ? (
        <AccountTypeDialog account={data} onClose={close} onChanged={changed} />
      ) : null}
      {data && open === "password" ? (
        <PasswordDialog email={data.email} onClose={close} />
      ) : null}
    </Page>
  );
}
