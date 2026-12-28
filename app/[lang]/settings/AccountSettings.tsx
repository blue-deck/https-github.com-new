"use client";

import {
  BadgeCheck,
  Ban,
  Bell,
  Download,
  FileText,
  KeyRound,
  LifeBuoy,
  Mail,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Card, CardBody, Pill, Row, Rows } from "../../components/ui/Card";
import { Segments } from "../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../components/ui/Page";
import { ErrorState, Loading } from "../../components/ui/State";
import type { AccountSettings as Account } from "../../lib/accountSettings";
import { accountType } from "../../lib/accountTypes";
import { failureText } from "../../lib/failureText";
import { languages } from "../../lib/languages";
import { canUseCrewWorkspace } from "../../lib/marketplaceCapabilities";
import { useMemberData } from "../../lib/memberApi";
import { supabase } from "../../lib/supabase";
import { positionLabel } from "../../lib/yachtLabels";
import { AccountCopyDialog } from "./AccountCopyDialog";
import { AccountTypeDialog } from "./AccountTypeDialog";
import { BlockedPeopleDialog } from "./BlockedPeopleDialog";
import { DeleteAccountDialog } from "./DeleteAccountDialog";
import { EmailDialog } from "./EmailDialog";
import { NameDialog } from "./NameDialog";
import { PasswordDialog } from "./PasswordDialog";
import { useAccountCopy } from "./useAccountCopy";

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
    notifications: "Notifications",
    notificationsText: "What BlueDeck tells you about, and how",
    security: "Security",
    password: "Password",
    change: "Change password",
    blocked: "Blocked people",
    blockedText: "See the list and remove a block",
    data: "Your data",
    copy: "Download my data",
    copyText: "Everything BlueDeck holds about you, in one file",
    remove: "Delete my account",
    removeText: "Your account and your data are deleted for good",
    help: "Help",
    support: "Support",
    privacy: "Privacy Policy",
    terms: "Terms of Use",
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
    notifications: "Bildirimler",
    notificationsText: "Neleri, nasıl haber verelim?",
    security: "Güvenlik",
    password: "Şifre",
    change: "Şifreyi değiştir",
    blocked: "Engellediğiniz kişiler",
    blockedText: "Listeyi görün, engeli kaldırın",
    data: "Verileriniz",
    copy: "Verilerimi indir",
    copyText: "BlueDeck’in sizinle ilgili tuttuğu her şey tek dosyada",
    remove: "Hesabımı sil",
    removeText: "Hesabınız ve verileriniz kalıcı olarak silinir",
    help: "Yardım",
    support: "Destek",
    privacy: "Gizlilik Politikası",
    terms: "Kullanım Şartları",
  },
} as const;

export function AccountSettings() {
  const { language, setLanguage } = useLanguage();
  const c = copy[language];
  const { data, error, loading, old, reload, change } =
    useMemberData<Account>("/api/account");
  const [open, setOpen] = useState<
    "name" | "email" | "type" | "password" | "blocked" | "copy" | "delete"
  >();
  const close = () => setOpen(undefined);
  const accountCopy = useAccountCopy();

  function openCopy() {
    if (accountCopy.state.step !== "ready") void accountCopy.start();
    setOpen("copy");
  }

  /** The new state for this page, and for everything that reads the session. */
  function changed(part: Partial<Account> = {}) {
    change((current) => ({ ...current, ...part }));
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
                    (part, index, [type]) =>
                      part &&
                      (!index ||
                        part.toLocaleLowerCase(language) !==
                          type.toLocaleLowerCase(language)),
                  )
                  .join(" · ")}
                // Type and position are changed together, so both have to be
                // the ones of today.
                onClick={old ? undefined : () => setOpen("type")}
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
                  lang: item.code,
                }))}
                value={language}
                onChange={setLanguage}
              />
            </CardBody>
          </Card>

          <Card>
            <Rows>
              <Row
                icon={Bell}
                title={c.notifications}
                detail={c.notificationsText}
                href="/settings/notifications"
              />
            </Rows>
          </Card>

          <Card title={c.security}>
            <Rows>
              <Row
                icon={KeyRound}
                title={c.password}
                detail={c.change}
                onClick={() => setOpen("password")}
              />
              <Row
                icon={Ban}
                title={c.blocked}
                detail={c.blockedText}
                onClick={() => setOpen("blocked")}
              />
            </Rows>
          </Card>

          <Card title={c.data}>
            <Rows>
              <Row
                icon={Download}
                title={c.copy}
                detail={c.copyText}
                onClick={openCopy}
              />
              <Row
                icon={Trash2}
                tone="danger"
                title={c.remove}
                detail={c.removeText}
                onClick={() => setOpen("delete")}
              />
            </Rows>
          </Card>

          <Card title={c.help}>
            <Rows>
              <Row icon={LifeBuoy} title={c.support} href="/support" />
              <Row icon={ShieldCheck} title={c.privacy} href="/privacy" />
              <Row icon={FileText} title={c.terms} href="/terms" />
            </Rows>
          </Card>
        </Stack>
      ) : error ? (
        <ErrorState
          message={failureText(error, language)}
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
      {open === "blocked" ? <BlockedPeopleDialog onClose={close} /> : null}
      {open === "copy" ? (
        <AccountCopyDialog
          state={accountCopy.state}
          onStart={() => void accountCopy.start()}
          onSave={async () => {
            if (await accountCopy.save()) close();
          }}
          onClose={close}
        />
      ) : null}
      {data && open === "delete" ? (
        <DeleteAccountDialog account={data} onCopy={openCopy} onClose={close} />
      ) : null}
    </Page>
  );
}
