"use client";

import { MailCheck } from "lucide-react";
import { useState } from "react";
import { notify } from "../../lib/feedback";
import {
  askSignIn,
  keepingNextPage,
  readNextPage,
  useNextPage,
} from "../../lib/signIn";
import { useLanguage } from "../LanguageProvider";
import { Button, ButtonLink } from "../ui/Button";
import { CardHint } from "../ui/Card";
import { FormError } from "../ui/Form";
import { Page, Stack } from "../ui/Page";
import { EmptyState } from "../ui/State";
import { useSecurityCheck } from "../useSecurityCheck";

const copy = {
  en: {
    title: "Confirm your e-mail address",
    text: (email: string) =>
      `We sent a link to ${email}. Your account is ready as soon as you open it.`,
    waitingTitle: "One step is left",
    waitingText: (email: string) =>
      `Open the link we sent to ${email}. We can also send you a new one.`,
    again: "Send a new link",
    sent: "A new link was sent.",
    login: "Log in",
    spam: "Nothing there? Check your spam folder.",
    known:
      "If you already have an account with this address, we send nothing: just log in.",
    wait: "Please wait a minute and try again.",
    failed: "The link could not be sent. Please try again.",
  },
  tr: {
    title: "E-posta adresinizi onaylayın",
    text: (email: string) =>
      `${email} adresine bir bağlantı gönderdik. Bağlantıyı açtığınızda hesabınız hazır olur.`,
    waitingTitle: "Bir adım kaldı",
    waitingText: (email: string) =>
      `${email} adresine gönderdiğimiz bağlantıyı açın. İsterseniz yenisini gönderelim.`,
    again: "Yeni bağlantı gönder",
    sent: "Yeni bağlantı gönderildi.",
    login: "Giriş yap",
    spam: "E-posta gelmediyse istenmeyen posta klasörüne bakın.",
    known:
      "Bu adresle zaten hesabınız varsa e-posta göndermeyiz; doğrudan giriş yapabilirsiniz.",
    wait: "Lütfen bir dakika bekleyip yeniden deneyin.",
    failed: "Bağlantı gönderilemedi. Lütfen yeniden deneyin.",
  },
} as const;

/**
 * What is left to do for a new account. `onLogin` goes back to the login form
 * for somebody who tried to log in before opening the link.
 */
export function ConfirmEmail({
  siteKey,
  email,
  onLogin,
}: {
  siteKey: string;
  email: string;
  onLogin?: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const next = useNextPage();
  const check = useSecurityCheck(siteKey, "account_access");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<"" | "check" | "wait" | "failed">("");

  async function sendAgain() {
    setProblem("");
    setPending(true);
    const captchaToken = await check.pass();
    if (captchaToken === null) {
      setProblem("check");
      setPending(false);
      return;
    }
    const result = await askSignIn("resend-confirmation", {
      email,
      next: readNextPage(),
      captchaToken,
    });
    check.renew();
    setPending(false);
    if (result.ok) notify.success(c.sent);
    else if (result.code === "rate_limited") setProblem("wait");
    else setProblem(result.code.startsWith("captcha") ? "check" : "failed");
  }

  return (
    <Page width="narrow">
      <Stack>
        <div role="status">
          <EmptyState
            level={1}
            icon={MailCheck}
            title={onLogin ? c.waitingTitle : c.title}
            action={
              <>
                <Button pending={pending} onClick={() => void sendAgain()}>
                  {c.again}
                </Button>
                {onLogin ? (
                  <Button tone="primary" disabled={pending} onClick={onLogin}>
                    {c.login}
                  </Button>
                ) : (
                  <ButtonLink
                    tone="primary"
                    href={keepingNextPage("/login", next)}
                  >
                    {c.login}
                  </ButtonLink>
                )}
              </>
            }
          >
            {onLogin ? c.waitingText(email) : c.text(email)}
          </EmptyState>
        </div>
        {check.widget}
        <FormError
          message={problem === "check" ? check.failure : problem && c[problem]}
        />
        <CardHint>{onLogin ? c.spam : `${c.spam} ${c.known}`}</CardHint>
      </Stack>
    </Page>
  );
}
