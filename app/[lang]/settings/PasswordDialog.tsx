"use client";

import type { AuthError } from "@supabase/supabase-js";
import Link from "next/link";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Fields, FormError } from "../../components/ui/Form";
import {
  PasswordInput,
  PasswordRules,
} from "../../components/ui/PasswordInput";
import { Note } from "../../components/ui/State";
import { notify } from "../../lib/feedback";
import { isStrongPassword } from "../../lib/passwordRules";
import { supabase } from "../../lib/supabase";

const copy = {
  en: {
    title: "Change password",
    present: "Current password",
    forgot: "Forgot your password?",
    next: "New password",
    code: "Code from the email",
    codeTitle: "One more step",
    codeText: (email: string) =>
      `You logged in more than a day ago. For your safety we sent a code to ${email}.`,
    codeAgain: "Send a new code",
    codeSentAgain: "A new code was sent.",
    cancel: "Cancel",
    save: "Change password",
    saved: "Your password was changed. Your other devices were logged out.",
    presentMissing: "Enter your current password.",
    weak: "The new password does not meet every point yet.",
    codeMissing: "Enter the code from the email.",
    guessable: "This password is easy to guess. Choose another one.",
    presentWrong: "Your current password is not correct.",
    same: "The new password must be different from the current one.",
    codeWrong: "This code is not correct or no longer valid.",
    wait: "Please wait a minute and try again.",
    failed: "Your password could not be changed. Please try again.",
  },
  tr: {
    title: "Şifreyi değiştir",
    present: "Şimdiki şifre",
    forgot: "Şifrenizi unuttunuz mu?",
    next: "Yeni şifre",
    code: "E-postadaki kod",
    codeTitle: "Bir adım kaldı",
    codeText: (email: string) =>
      `Bir günden uzun süre önce giriş yaptınız. Güvenliğiniz için ${email} adresine bir kod gönderdik.`,
    codeAgain: "Yeni kod gönder",
    codeSentAgain: "Yeni kod gönderildi.",
    cancel: "Vazgeç",
    save: "Şifreyi değiştir",
    saved: "Şifreniz değiştirildi. Diğer cihazlarınızdan çıkış yapıldı.",
    presentMissing: "Şimdiki şifrenizi girin.",
    weak: "Yeni şifre henüz tüm maddeleri karşılamıyor.",
    codeMissing: "E-postadaki kodu girin.",
    guessable: "Bu şifre kolay tahmin edilir. Başka bir şifre seçin.",
    presentWrong: "Şimdiki şifreniz doğru değil.",
    same: "Yeni şifre şimdikinden farklı olmalı.",
    codeWrong: "Bu kod doğru değil veya süresi dolmuş.",
    wait: "Lütfen bir dakika bekleyip yeniden deneyin.",
    failed: "Şifreniz değiştirilemedi. Lütfen yeniden deneyin.",
  },
} as const;

export function PasswordDialog({
  email,
  onClose,
}: {
  email: string;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [present, setPresent] = useState("");
  const [next, setNext] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  async function save() {
    const missing = !present
      ? c.presentMissing
      : !isStrongPassword(next)
        ? c.weak
        : codeSent && !code.trim()
          ? c.codeMissing
          : "";
    setProblem(missing);
    if (missing) return;

    setSaving(true);
    // The sign-in service checks the current password itself. Logging in a
    // second time to test it would need another security check.
    const { error } = await supabase.auth.updateUser({
      current_password: present,
      password: next,
      ...(codeSent ? { nonce: code.trim() } : {}),
    });
    if (!error) {
      notify.success(c.saved);
      onClose();
      return;
    }
    if (error.code === "reauthentication_needed") {
      await sendCode();
      return;
    }
    setProblem(explain(error));
    setSaving(false);
    // The code is used up as soon as it was right, whatever failed after it.
    // The next attempt asks for a new one.
    if (
      ["current_password_invalid", "same_password"].includes(`${error.code}`)
    ) {
      setCodeSent(false);
      setCode("");
    }
  }

  async function sendCode() {
    setProblem("");
    setSaving(true);
    const { error } = await supabase.auth.reauthenticate();
    setSaving(false);
    if (error) {
      setProblem(explain(error));
      return;
    }
    if (codeSent) notify.success(c.codeSentAgain);
    setCode("");
    setCodeSent(true);
  }

  function explain(error: AuthError) {
    const reason: string | undefined = error.code;
    switch (reason) {
      case "current_password_invalid":
        return c.presentWrong;
      case "same_password":
        return c.same;
      case "weak_password":
        return c.guessable;
      case "reauthentication_not_valid":
      case "otp_expired":
        return c.codeWrong;
      case "over_email_send_rate_limit":
      case "over_request_rate_limit":
        return c.wait;
      default:
        return c.failed;
    }
  }

  return (
    <Dialog
      title={c.title}
      busy={saving}
      onClose={onClose}
      onSubmit={() => void save()}
      footer={
        <>
          <Button tone="quiet" disabled={saving} onClick={onClose}>
            {c.cancel}
          </Button>
          <Button type="submit" tone="primary" pending={saving}>
            {c.save}
          </Button>
        </>
      }
    >
      <Fields>
        {/* Password managers look for the account the password belongs to. */}
        <input
          type="email"
          name="username"
          value={email}
          autoComplete="username"
          readOnly
          hidden
        />
        <Field
          label={c.present}
          hint={<Link href="/forgot-password">{c.forgot}</Link>}
        >
          {(control) => (
            <PasswordInput
              control={control}
              value={present}
              autoComplete="current-password"
              autoFocus
              onChange={setPresent}
            />
          )}
        </Field>
        <Field label={c.next}>
          {(control) => (
            <PasswordInput
              control={control}
              value={next}
              autoComplete="new-password"
              onChange={setNext}
            />
          )}
        </Field>
        <PasswordRules password={next} />
        {codeSent ? (
          <>
            <Note
              tone="info"
              title={c.codeTitle}
              actions={
                <Button
                  size="small"
                  disabled={saving}
                  onClick={() => void sendCode()}
                >
                  {c.codeAgain}
                </Button>
              }
            >
              {c.codeText(email)}
            </Note>
            <Field label={c.code}>
              {(control) => (
                <input
                  {...control}
                  value={code}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  onChange={(event) => setCode(event.target.value)}
                />
              )}
            </Field>
          </>
        ) : null}
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
