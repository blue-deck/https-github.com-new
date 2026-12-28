"use client";

import Link from "next/link";
import {
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { ConfirmEmail } from "../../components/signin/ConfirmEmail";
import { SignInPage } from "../../components/signin/SignInPage";
import { useEarlyForm } from "../../components/signin/useEarlyForm";
import { Button } from "../../components/ui/Button";
import { Card, CardBody } from "../../components/ui/Card";
import { Checkbox, Field, Fields, FormError } from "../../components/ui/Form";
import { PasswordInput } from "../../components/ui/PasswordInput";
import { useSecurityCheck } from "../../components/useSecurityCheck";
import { isEmailAddress } from "../../lib/emailAddress";
import { isOwnDevice } from "../../lib/ownDevice";
import {
  askSignIn,
  keepingNextPage,
  readNextPage,
  rememberEmail,
  typedEmail,
  useNextPage,
} from "../../lib/signIn";
import { tooManyAttempts } from "../../lib/tooManyAttempts";
import { startWebBrowserSession } from "../../lib/webBrowserSession";

const copy = {
  en: {
    title: "Log in",
    email: "E-mail address",
    emailMissing: "Enter your e-mail address.",
    password: "Password",
    passwordMissing: "Enter your password.",
    forgot: "Forgot your password?",
    stay: "Keep me logged in on this device",
    shared: "Leave this off on a shared computer.",
    login: "Log in",
    noAccount: "No account yet?",
    create: "Create one",
    problems: {
      invalid_credentials: "The e-mail address or password is not correct.",
      weak_password:
        "This password no longer meets our security rules. Please set a new one.",
      account_suspended:
        "BlueDeck has suspended this account. If you think this is a mistake, write to us.",
      unreachable:
        "BlueDeck cannot be reached right now. Check your connection and try again.",
      not_kept:
        "This browser does not let BlueDeck keep you logged in. Leave private browsing or allow site data for bluedeck.app, make sure the device has free space, and try again.",
    },
    setNew: "Set a new password",
    write: "Write to support",
  },
  tr: {
    title: "Giriş yapın",
    email: "E-posta adresi",
    emailMissing: "E-posta adresinizi yazın.",
    password: "Şifre",
    passwordMissing: "Şifrenizi yazın.",
    forgot: "Şifrenizi unuttunuz mu?",
    stay: "Bu cihazda oturumum açık kalsın",
    shared: "Ortak kullanılan bilgisayarda işaretlemeyin.",
    login: "Giriş yap",
    noAccount: "Hesabınız yok mu?",
    create: "Hesap açın",
    problems: {
      invalid_credentials: "E-posta adresi veya şifre doğru değil.",
      weak_password:
        "Bu şifre artık güvenlik kurallarımıza uymuyor. Lütfen yeni bir şifre belirleyin.",
      account_suspended:
        "BlueDeck bu hesabı askıya aldı. Bunun bir hata olduğunu düşünüyorsanız bize yazın.",
      unreachable:
        "Şu anda BlueDeck’e ulaşılamıyor. Bağlantınızı kontrol edip yeniden deneyin.",
      not_kept:
        "Tarayıcınız oturumunuzun açık kalmasına izin vermiyor. Gizli sekmeden çıkın ya da bluedeck.app için site verilerine izin verin, cihazda boş yer olduğundan emin olun ve yeniden deneyin.",
    },
    setNew: "Yeni şifre belirle",
    write: "Desteğe yaz",
  },
} as const;

type Refusal = keyof (typeof copy)["en"]["problems"];
type Problem = "" | "check" | "wait" | Refusal;

/** What kind of device this is does not change while the page is open. */
const neverChanges = () => () => {};

export function LoginForm({ siteKey }: { siteKey: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const next = useNextPage();
  const check = useSecurityCheck(siteKey, "account_access", true);
  // On a phone it is on from the start, on a computer the member decides.
  const usuallyStays = useSyncExternalStore(
    neverChanges,
    isOwnDevice,
    () => false,
  );
  const [chosenStay, setChosenStay] = useState<boolean>();
  const stay = chosenStay ?? usuallyStays;
  const [missing, setMissing] = useState<"" | "email" | "password">("");
  const [problem, setProblem] = useState<Problem>("");
  const [wait, setWait] = useState(0);
  const [pending, setPending] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState("");
  const earlyForm = useEarlyForm((typed) => {
    if (typed.has("stay")) setChosenStay(true);
  });

  async function logIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    // The browser may have filled the fields in before this page was ready, so
    // the form itself knows best what is in them.
    const form = event.currentTarget;
    const entries = new FormData(form);
    const email = `${entries.get("email")}`.trim().toLowerCase();
    const password = `${entries.get("password")}`;
    const lacks = !isEmailAddress(email)
      ? "email"
      : !password
        ? "password"
        : "";
    setMissing(lacks);
    setProblem("");
    if (lacks) {
      form.querySelector<HTMLElement>(`[name="${lacks}"]`)?.focus();
      return;
    }

    rememberEmail(email);
    setPending(true);
    const captchaToken = await check.pass();
    if (captchaToken === null) {
      setProblem("check");
      setPending(false);
      return;
    }
    const result = await askSignIn("login", { email, password, captchaToken });
    if (result.ok) {
      const session = await startWebBrowserSession({
        accessToken: `${result.answer.accessToken}`,
        refreshToken: `${result.answer.refreshToken}`,
        staySignedIn: stay,
      });
      if (session === "started") {
        // "Back" leads to the page before this form, not to the form.
        window.location.replace(readNextPage());
        return;
      }
      setProblem(session);
    } else {
      setWait(result.wait);
      if (result.code === "email_not_confirmed") setUnconfirmed(email);
      else if (result.code === "rate_limited") setProblem("wait");
      else if (result.code.startsWith("captcha")) setProblem("check");
      else setProblem(isRefusal(result.code) ? result.code : "unreachable");
    }
    check.renew();
    setPending(false);
  }

  if (unconfirmed) {
    return (
      <ConfirmEmail
        siteKey={siteKey}
        email={unconfirmed}
        onLogin={() => setUnconfirmed("")}
      />
    );
  }

  const problems: Record<Problem, string> = {
    "": "",
    check: check.failure,
    wait: tooManyAttempts(wait, language),
    ...c.problems,
  };
  const ways: Partial<Record<Problem, ReactNode>> = {
    weak_password: <Link href="/forgot-password">{c.setNew}</Link>,
    account_suspended: <Link href="/support">{c.write}</Link>,
  };
  return (
    <SignInPage
      // Who is just logging in here goes on when everything is in place.
      forGuests={!pending}
      title={c.title}
      below={
        <>
          {c.noAccount}{" "}
          <Link href={keepingNextPage("/signup", next)}>{c.create}</Link>
        </>
      }
    >
      <Card>
        <CardBody>
          <form
            {...earlyForm}
            noValidate
            onSubmit={(event) => void logIn(event)}
          >
            <Fields>
              <Field
                label={c.email}
                error={missing === "email" ? c.emailMissing : ""}
              >
                {(control) => (
                  <input
                    {...control}
                    name="email"
                    type="email"
                    defaultValue={typedEmail()}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    onChange={(event) => rememberEmail(event.target.value)}
                  />
                )}
              </Field>
              <Field
                label={c.password}
                hint={<Link href="/forgot-password">{c.forgot}</Link>}
                error={missing === "password" ? c.passwordMissing : ""}
              >
                {(control) => (
                  <PasswordInput
                    control={control}
                    name="password"
                    autoComplete="current-password"
                  />
                )}
              </Field>
              <Checkbox
                name="stay"
                hint={c.shared}
                checked={stay}
                onChange={setChosenStay}
              >
                {c.stay}
              </Checkbox>
              {check.widget}
              <FormError message={problems[problem]} action={ways[problem]} />
              <Button type="submit" tone="primary" wide pending={pending}>
                {c.login}
              </Button>
            </Fields>
          </form>
        </CardBody>
      </Card>
    </SignInPage>
  );
}

function isRefusal(code: string): code is Refusal {
  return Object.hasOwn(copy.en.problems, code);
}
