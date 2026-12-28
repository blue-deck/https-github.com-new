"use client";

import { MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { RobotTrap, SignInPage } from "../../components/signin/SignInPage";
import { useEarlyForm } from "../../components/signin/useEarlyForm";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Card, CardBody, CardHint } from "../../components/ui/Card";
import { Field, Fields, FormError } from "../../components/ui/Form";
import { Page, Stack } from "../../components/ui/Page";
import { EmptyState } from "../../components/ui/State";
import { useSecurityCheck } from "../../components/useSecurityCheck";
import { isEmailAddress } from "../../lib/emailAddress";
import { askSignIn, rememberEmail, typedEmail } from "../../lib/signIn";
import { useSignedInUser } from "../../lib/signedInUser";
import { tooManyAttempts } from "../../lib/tooManyAttempts";

const copy = {
  en: {
    title: "Forgot your password?",
    text: "Enter your e-mail address. We will send you a link to set a new one.",
    login: "Log in",
    settings: "Settings",
    email: "E-mail address",
    emailMissing: "Enter a valid e-mail address.",
    send: "Send the link",
    sentTitle: "Check your e-mail",
    sentText: (email: string) =>
      `If there is an account for ${email}, we have sent a link to it. The link works for one hour.`,
    sentHint:
      "Nothing there? Check your spam folder, or try again in a few minutes.",
    again: "Try again",
    failed:
      "BlueDeck cannot be reached right now. Check your connection and try again.",
  },
  tr: {
    title: "Şifrenizi unuttunuz mu?",
    text: "E-posta adresinizi yazın. Yeni şifre belirlemeniz için bir bağlantı gönderelim.",
    login: "Giriş yap",
    settings: "Ayarlar",
    email: "E-posta adresi",
    emailMissing: "Geçerli bir e-posta adresi yazın.",
    send: "Bağlantıyı gönder",
    sentTitle: "E-postanıza bakın",
    sentText: (email: string) =>
      `${email} adresiyle bir hesap varsa bağlantıyı gönderdik. Bağlantı bir saat geçerlidir.`,
    sentHint:
      "E-posta gelmediyse istenmeyen posta klasörüne bakın veya birkaç dakika sonra yeniden deneyin.",
    again: "Yeniden dene",
    failed:
      "Şu anda BlueDeck’e ulaşılamıyor. Bağlantınızı kontrol edip yeniden deneyin.",
  },
} as const;

export function ForgotPassword({ siteKey }: { siteKey: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  // Members come here from their settings as well.
  const signedIn = Boolean(useSignedInUser());
  const check = useSecurityCheck(siteKey, "forgot_password");
  const [wrong, setWrong] = useState(false);
  const [problem, setProblem] = useState<"" | "check" | "wait" | "failed">("");
  const [wait, setWait] = useState(0);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const earlyForm = useEarlyForm((_typed, begun) => {
    if (begun) check.start();
  });

  const home = signedIn
    ? { href: "/settings", label: c.settings }
    : { href: "/login", label: c.login };

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const entries = new FormData(form);
    const email = `${entries.get("email")}`.trim().toLowerCase();
    setProblem("");
    setWrong(!isEmailAddress(email));
    if (!isEmailAddress(email)) {
      form.querySelector<HTMLElement>('[name="email"]')?.focus();
      return;
    }

    setPending(true);
    const captchaToken = await check.pass();
    if (captchaToken === null) {
      setProblem("check");
      setPending(false);
      return;
    }
    const result = await askSignIn("forgot-password", {
      email,
      captchaToken,
      website: `${entries.get("website") ?? ""}`,
    });
    check.renew();
    setPending(false);
    if (result.ok) {
      setSentTo(email);
      return;
    }
    setWait(result.wait);
    if (result.code === "rate_limited") setProblem("wait");
    else if (result.code === "invalid_email") setWrong(true);
    else setProblem(result.code.startsWith("captcha") ? "check" : "failed");
  }

  if (sentTo) {
    return (
      <Page width="narrow">
        <Stack>
          <div role="status">
            <EmptyState
              level={1}
              icon={MailCheck}
              title={c.sentTitle}
              action={
                <>
                  <Button onClick={() => setSentTo("")}>{c.again}</Button>
                  <ButtonLink tone="primary" href={home.href}>
                    {home.label}
                  </ButtonLink>
                </>
              }
            >
              {c.sentText(sentTo)}
            </EmptyState>
          </div>
          <CardHint>{c.sentHint}</CardHint>
        </Stack>
      </Page>
    );
  }

  const problems = {
    "": "",
    check: check.failure,
    wait: tooManyAttempts(wait, language),
    failed: c.failed,
  };
  return (
    <SignInPage title={c.title} description={c.text} back={home}>
      <Card>
        <CardBody>
          <form
            {...earlyForm}
            noValidate
            onSubmit={(event) => void send(event)}
            onFocus={check.start}
          >
            <Fields>
              <Field label={c.email} error={wrong ? c.emailMissing : ""}>
                {(control) => (
                  <input
                    {...control}
                    name="email"
                    type="email"
                    defaultValue={typedEmail()}
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    onChange={(event) => rememberEmail(event.target.value)}
                  />
                )}
              </Field>
              <RobotTrap />
              {check.widget}
              <FormError message={problems[problem]} />
              <Button type="submit" tone="primary" wide pending={pending}>
                {c.send}
              </Button>
            </Fields>
          </form>
        </CardBody>
      </Card>
    </SignInPage>
  );
}
