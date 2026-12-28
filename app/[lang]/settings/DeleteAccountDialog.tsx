"use client";

import Link from "next/link";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Fields, FormError } from "../../components/ui/Form";
import { PasswordInput } from "../../components/ui/PasswordInput";
import { Note } from "../../components/ui/State";
import type { AccountSettings } from "../../lib/accountSettings";
import { translatePhrase } from "../../lib/i18n";
import {
  canManageYachts,
  canUseCrewWorkspace,
} from "../../lib/marketplaceCapabilities";
import { memberApi, memberApiMessage } from "../../lib/memberApi";
import { endWebBrowserSession } from "../../lib/webBrowserSession";
import { getWebSessionLogoutHref } from "../../lib/webSessionInactivity";
import styles from "./settings.module.css";

const copy = {
  en: {
    title: "Delete your account?",
    text: "This cannot be undone.",
    gone: "Deleted for good:",
    account: "your name, e-mail address and login",
    profile: "your profile, CV, photos and documents",
    applications: "your applications, invitations and places on board",
    yachts: (count: number) =>
      count
        ? `your ${count === 1 ? "yacht" : `${count} yachts`} with crew list, checklists and documents`
        : "",
    jobPosts: "your job posts with the applications you received",
    messages: "your conversations, for the other person too",
    stays:
      "Tasks you finished on a yacht stay in its checklists, without your name.",
    copyTitle: "Keep a copy?",
    copy: "Download your data",
    password: "Your password",
    forgot: "Forgot your password?",
    missing: "Enter your password.",
    cancel: "Keep account",
    confirm: "Delete account",
  },
  tr: {
    title: "Hesabınız silinsin mi?",
    text: "Bu işlem geri alınamaz.",
    gone: "Kalıcı olarak silinir:",
    account: "adınız, e-posta adresiniz ve giriş bilgileriniz",
    profile: "profiliniz, CV’niz, fotoğraflarınız ve belgeleriniz",
    applications: "başvurularınız, davetleriniz ve yattaki görevleriniz",
    yachts: (count: number) =>
      count
        ? `${count === 1 ? "yatınız" : `${count} yatınız`}; ekip listesi, kontrol listeleri ve belgeleriyle`
        : "",
    jobPosts: "ilanlarınız ve aldığınız başvurular",
    messages: "yazışmalarınız; karşınızdaki kişide de silinir",
    stays: "Yatlarda tamamladığınız görevler listelerde adınız olmadan kalır.",
    copyTitle: "Bir kopya saklamak ister misiniz?",
    copy: "Verilerimi indir",
    password: "Şifreniz",
    forgot: "Şifrenizi unuttunuz mu?",
    missing: "Şifrenizi girin.",
    cancel: "Hesabım kalsın",
    confirm: "Hesabımı sil",
  },
} as const;

export function DeleteAccountDialog({
  account,
  onCopy,
  onClose,
}: {
  account: AccountSettings;
  onCopy: () => void;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState("");

  const worksOnBoard = canUseCrewWorkspace(account.role);
  const runsYachts = canManageYachts(account.role);
  const gone = [
    c.account,
    worksOnBoard ? c.profile : "",
    worksOnBoard ? c.applications : "",
    runsYachts ? c.yachts(account.ties.yachts) : "",
    runsYachts ? c.jobPosts : "",
    c.messages,
  ].filter(Boolean);

  async function remove() {
    if (!password) {
      setProblem(c.missing);
      return;
    }
    setProblem("");
    setDeleting(true);
    try {
      await memberApi("/api/account/deletion", {
        method: "POST",
        body: { password },
        seconds: 70,
      });
    } catch (error) {
      setProblem(translatePhrase(memberApiMessage(error), language));
      setDeleting(false);
      return;
    }
    // Every open tab of this browser follows to the page that says goodbye.
    await endWebBrowserSession("deleted");
    window.location.replace(getWebSessionLogoutHref("deleted"));
  }

  return (
    <Dialog
      title={c.title}
      description={c.text}
      busy={deleting}
      onClose={onClose}
      onSubmit={() => void remove()}
      footer={
        <>
          <Button tone="quiet" disabled={deleting} onClick={onClose}>
            {c.cancel}
          </Button>
          <Button type="submit" tone="danger-solid" pending={deleting}>
            {c.confirm}
          </Button>
        </>
      }
    >
      <Fields>
        <div className={styles.gone}>
          <p>{c.gone}</p>
          <ul>
            {gone.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>{c.stays}</p>
        </div>
        <Note
          title={c.copyTitle}
          actions={
            <Button size="small" disabled={deleting} onClick={onCopy}>
              {c.copy}
            </Button>
          }
        />
        {/* Password managers look for the account the password belongs to. */}
        <input
          type="email"
          name="username"
          value={account.email}
          autoComplete="username"
          readOnly
          hidden
        />
        <Field
          label={c.password}
          hint={<Link href="/forgot-password">{c.forgot}</Link>}
        >
          {(control) => (
            <PasswordInput
              control={control}
              value={password}
              autoComplete="current-password"
              onChange={setPassword}
            />
          )}
        </Field>
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
