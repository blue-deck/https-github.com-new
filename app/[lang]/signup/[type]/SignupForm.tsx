"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { PositionSelect } from "../../../components/PositionSelect";
import { ConfirmEmail } from "../../../components/signin/ConfirmEmail";
import { RobotTrap, SignInPage } from "../../../components/signin/SignInPage";
import { useEarlyForm } from "../../../components/signin/useEarlyForm";
import { Button } from "../../../components/ui/Button";
import { Card, CardBody } from "../../../components/ui/Card";
import {
  Checkbox,
  Field,
  Fields,
  FormError,
} from "../../../components/ui/Form";
import {
  PasswordInput,
  PasswordRules,
} from "../../../components/ui/PasswordInput";
import { useSecurityCheck } from "../../../components/useSecurityCheck";
import { accountType } from "../../../lib/accountTypes";
import { isEmailAddress } from "../../../lib/emailAddress";
import { currentLegalAcceptance } from "../../../lib/legalPolicies";
import type { MarketplaceAccountRole } from "../../../lib/marketplaceCapabilities";
import { isStrongPassword } from "../../../lib/passwordRules";
import {
  askSignIn,
  keepingNextPage,
  readNextPage,
  rememberEmail,
  typedEmail,
  useNextPage,
} from "../../../lib/signIn";
import { tooManyAttempts } from "../../../lib/tooManyAttempts";
import { getDefaultPositionForAccountType } from "../../../lib/yachtOperations";

const copy = {
  en: {
    title: (type: string) => `${type} account`,
    back: "Account types",
    name: "Name and surname",
    position: "Position",
    choosePosition: "Choose your position",
    email: "Email address",
    emailHint: "We send a link to this address to confirm it.",
    password: "Password",
    accept: (privacy: ReactNode, terms: ReactNode) => (
      <>
        I have read and accept the {privacy} and the {terms}.
      </>
    ),
    privacy: "Privacy Policy",
    terms: "Terms of Use",
    create: "Create account",
    haveAccount: "Already have an account?",
    login: "Log in",
    missing: {
      fullName: "Enter your name and surname.",
      position: "Choose your position.",
      email: "Enter a valid email address.",
      password: "The password does not meet every point yet.",
      accept: "Please accept both to create your account.",
    },
    nameRefused:
      "This name cannot be used on BlueDeck. Please enter your real name.",
    problems: {
      legal_acceptance_required:
        "Our terms have changed. Please reload the page and try again.",
      unreachable:
        "BlueDeck cannot be reached right now. Check your connection and try again.",
      failed: "The account could not be created. Please try again.",
    },
  },
  tr: {
    title: (type: string) => `${type} hesabı`,
    back: "Hesap türleri",
    name: "Ad ve soyad",
    position: "Pozisyon",
    choosePosition: "Pozisyonunuzu seçin",
    email: "E-posta adresi",
    emailHint: "Onaylamanız için bu adrese bir bağlantı göndeririz.",
    password: "Şifre",
    accept: (privacy: ReactNode, terms: ReactNode) => (
      <>
        {privacy} ve {terms} okudum, kabul ediyorum.
      </>
    ),
    privacy: "Gizlilik Politikası’nı",
    terms: "Kullanım Şartları’nı",
    create: "Hesap aç",
    haveAccount: "Hesabınız var mı?",
    login: "Giriş yapın",
    missing: {
      fullName: "Adınızı ve soyadınızı yazın.",
      position: "Pozisyonunuzu seçin.",
      email: "Geçerli bir e-posta adresi yazın.",
      password: "Şifre henüz tüm maddeleri karşılamıyor.",
      accept: "Hesap açmak için ikisini de kabul etmeniz gerekiyor.",
    },
    nameRefused: "Bu ad BlueDeck’te kullanılamaz. Lütfen gerçek adınızı yazın.",
    problems: {
      legal_acceptance_required:
        "Koşullarımız yenilendi. Lütfen sayfayı yenileyip yeniden deneyin.",
      unreachable:
        "Şu anda BlueDeck’e ulaşılamıyor. Bağlantınızı kontrol edip yeniden deneyin.",
      failed: "Hesap açılamadı. Lütfen yeniden deneyin.",
    },
  },
} as const;

type FieldName = keyof (typeof copy)["en"]["missing"];
type Problem = "" | "check" | "wait" | keyof (typeof copy)["en"]["problems"];

const maximumNameLength = 120;

export function SignupForm({
  role,
  siteKey,
}: {
  role: MarketplaceAccountRole;
  siteKey: string;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const next = useNextPage();
  const check = useSecurityCheck(siteKey, "signup");
  // Only a member of the crew has to say more than the type of the account.
  const usualPosition = getDefaultPositionForAccountType(role);
  const [position, setPosition] = useState(usualPosition);
  const [password, setPassword] = useState("");
  const [missing, setMissing] = useState<FieldName | "">("");
  const [nameRefused, setNameRefused] = useState(false);
  const [problem, setProblem] = useState<Problem>("");
  const [wait, setWait] = useState(0);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const earlyForm = useEarlyForm((typed, begun) => {
    setPosition(`${typed.get("position") ?? usualPosition}`);
    setPassword(`${typed.get("password") ?? ""}`);
    if (begun) check.start();
  });

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const entries = new FormData(form);
    const text = (name: string) => `${entries.get(name) ?? ""}`;
    const account = {
      fullName: text("fullName").trim(),
      role,
      position,
      email: text("email").trim().toLowerCase(),
      password: text("password"),
    };
    const lacks: FieldName | "" = !account.fullName
      ? "fullName"
      : !position
        ? "position"
        : !isEmailAddress(account.email)
          ? "email"
          : !isStrongPassword(account.password)
            ? "password"
            : !entries.has("accept")
              ? "accept"
              : "";
    setMissing(lacks);
    setNameRefused(false);
    setProblem("");
    if (lacks) {
      form.querySelector<HTMLElement>(`[name="${lacks}"]`)?.focus();
      return;
    }

    setPending(true);
    const captchaToken = await check.pass();
    if (captchaToken === null) {
      setProblem("check");
      setPending(false);
      return;
    }
    const result = await askSignIn("signup", {
      ...account,
      next: readNextPage(),
      captchaToken,
      website: text("website"),
      legalAcceptance: currentLegalAcceptance(),
    });
    check.renew();
    setPending(false);
    if (result.ok) {
      setSentTo(account.email);
      return;
    }
    setWait(result.wait);
    if (result.code === "name_refused") {
      setNameRefused(true);
      form.querySelector<HTMLElement>('[name="fullName"]')?.focus();
    } else if (result.code === "invalid_email") setMissing("email");
    else if (result.code === "weak_password") setMissing("password");
    else if (result.code === "rate_limited") setProblem("wait");
    else if (result.code.startsWith("captcha")) setProblem("check");
    else setProblem(isProblem(result.code) ? result.code : "failed");
  }

  if (sentTo) return <ConfirmEmail siteKey={siteKey} email={sentTo} />;

  const errorOf = (field: FieldName) =>
    missing === field ? c.missing[field] : "";
  const problems: Record<Problem, string> = {
    "": "",
    check: check.failure,
    wait: tooManyAttempts(wait, language),
    ...c.problems,
  };
  return (
    <SignInPage
      forGuests
      title={c.title(accountType(role, language).name)}
      back={{ href: keepingNextPage("/signup", next), label: c.back }}
      below={
        <>
          {c.haveAccount}{" "}
          <Link href={keepingNextPage("/login", next)}>{c.login}</Link>
        </>
      }
    >
      <Card>
        <CardBody>
          <form
            {...earlyForm}
            noValidate
            onSubmit={(event) => void create(event)}
            onFocus={check.start}
          >
            <Fields>
              <Field
                label={c.name}
                error={nameRefused ? c.nameRefused : errorOf("fullName")}
              >
                {(control) => (
                  <input
                    {...control}
                    name="fullName"
                    autoComplete="name"
                    maxLength={maximumNameLength}
                  />
                )}
              </Field>
              {usualPosition ? null : (
                <Field label={c.position} error={errorOf("position")}>
                  {(control) => (
                    <PositionSelect
                      control={control}
                      name="position"
                      value={position}
                      placeholder={c.choosePosition}
                      onChange={setPosition}
                    />
                  )}
                </Field>
              )}
              <Field
                label={c.email}
                hint={c.emailHint}
                error={errorOf("email")}
              >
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
              <Field label={c.password} error={errorOf("password")}>
                {(control) => (
                  <PasswordInput
                    control={control}
                    name="password"
                    value={password}
                    autoComplete="new-password"
                    onChange={setPassword}
                  />
                )}
              </Field>
              <PasswordRules password={password} />
              <Checkbox name="accept" error={errorOf("accept")}>
                {c.accept(
                  <Link href="/privacy" target="_blank">
                    {c.privacy}
                  </Link>,
                  <Link href="/terms" target="_blank">
                    {c.terms}
                  </Link>,
                )}
              </Checkbox>
              <RobotTrap />
              {check.widget}
              <FormError message={problems[problem]} />
              <Button type="submit" tone="primary" wide pending={pending}>
                {c.create}
              </Button>
            </Fields>
          </form>
        </CardBody>
      </Card>
    </SignInPage>
  );
}

function isProblem(
  code: string,
): code is keyof (typeof copy)["en"]["problems"] {
  return Object.hasOwn(copy.en.problems, code);
}
