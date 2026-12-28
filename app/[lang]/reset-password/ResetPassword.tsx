"use client";

import {
  CircleCheck,
  KeyRound,
  LoaderCircle,
  MailWarning,
  TriangleAlert,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { SignInPage } from "../../components/signin/SignInPage";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Card, CardBody } from "../../components/ui/Card";
import { Field, Fields, FormError } from "../../components/ui/Form";
import { Page } from "../../components/ui/Page";
import {
  PasswordInput,
  PasswordRules,
} from "../../components/ui/PasswordInput";
import { EmptyState } from "../../components/ui/State";
import { isStrongPassword } from "../../lib/passwordRules";
import { tooManyAttempts } from "../../lib/tooManyAttempts";
import {
  confirmRecovery,
  openRecovery,
  savePassword,
  type Recovery,
} from "./recovery";

const copy = {
  en: {
    title: "Set a new password",
    password: "New password",
    save: "Save password",
    weak: "The password does not meet every point yet.",
    lost: "BlueDeck cannot be reached right now. Check your connection and try again.",
    checking: "One moment…",
    ask: {
      title: "Set a new password",
      text: "Press “Continue” to use the link from the email. It works once.",
    },
    proceed: "Continue",
    unreachable: {
      title: "BlueDeck cannot be reached",
      text: "Check your connection and try again.",
    },
    again: "Try again",
    expired: {
      title: "This link no longer works",
      text: "It has expired or was used before. You can ask for a new one.",
    },
    unsure: {
      title: "Something went wrong",
      text: "Try to log in with your new password. If that does not work, ask for a new link.",
    },
    newLink: "Ask for a new link",
    saved: {
      title: "Your password was changed",
      text: "Log in with your new password. Your other devices were logged out.",
    },
    login: "Log in",
  },
  tr: {
    title: "Yeni şifre belirleyin",
    password: "Yeni şifre",
    save: "Şifreyi kaydet",
    weak: "Şifre henüz tüm maddeleri karşılamıyor.",
    lost: "Şu anda BlueDeck’e ulaşılamıyor. Bağlantınızı kontrol edip yeniden deneyin.",
    checking: "Bir saniye…",
    ask: {
      title: "Yeni şifre belirleyin",
      text: "E-postadaki bağlantıyı kullanmak için “Devam et”e basın. Bağlantı bir kez çalışır.",
    },
    proceed: "Devam et",
    unreachable: {
      title: "BlueDeck’e ulaşılamıyor",
      text: "Bağlantınızı kontrol edip yeniden deneyin.",
    },
    again: "Yeniden dene",
    expired: {
      title: "Bu bağlantı artık çalışmıyor",
      text: "Süresi dolmuş ya da daha önce kullanılmış. Yeni bir bağlantı isteyebilirsiniz.",
    },
    unsure: {
      title: "Bir sorun çıktı",
      text: "Yeni şifrenizle giriş yapmayı deneyin. Olmazsa yeni bir bağlantı isteyin.",
    },
    newLink: "Yeni bağlantı iste",
    saved: {
      title: "Şifreniz değiştirildi",
      text: "Yeni şifrenizle giriş yapın. Diğer cihazlarınızdan çıkış yapıldı.",
    },
    login: "Giriş yap",
  },
} as const;

type Stage = "checking" | Recovery | "saved" | "unsure";
type Notice = Exclude<Stage, "checking" | "ready">;

const icons: Record<Notice, LucideIcon> = {
  ask: KeyRound,
  unreachable: WifiOff,
  expired: MailWarning,
  unsure: TriangleAlert,
  saved: CircleCheck,
};

/** Opened from the email about a forgotten password. */
export function ResetPassword() {
  const { language } = useLanguage();
  const c = copy[language];
  const [stage, setStage] = useState<Stage>("checking");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<"" | "weak" | "lost" | "wait">("");
  const [wait, setWait] = useState(0);
  const [pending, setPending] = useState(false);
  const link = useRef({ search: "", hash: "" });
  const opened = useRef<Promise<Recovery>>(null);

  useEffect(() => {
    let shown = true;
    if (!opened.current) {
      const { search, hash, pathname } = window.location;
      link.current = { search, hash };
      // What the link proves must not stay in the history of the browser.
      window.history.replaceState(null, "", pathname);
      opened.current = openRecovery(link.current);
    }
    void opened.current.then((answer) => {
      if (shown) setStage(answer);
    });
    return () => {
      shown = false;
    };
  }, []);

  async function goOn(step: typeof openRecovery) {
    setPending(true);
    setStage(await step(link.current));
    setPending(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setProblem("");
    if (!isStrongPassword(password)) {
      setProblem("weak");
      return;
    }
    setPending(true);
    const saved = await savePassword(password);
    setPending(false);
    setWait(saved.wait);
    if (saved.outcome === "weak" || saved.outcome === "wait") {
      setProblem(saved.outcome);
    } else if (saved.outcome === "unreachable") setProblem("lost");
    else setStage(saved.outcome);
  }

  if (stage === "ready") {
    return (
      <SignInPage title={c.title}>
        <Card>
          <CardBody>
            <form noValidate onSubmit={(event) => void save(event)}>
              <Fields>
                <Field label={c.password}>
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
                <FormError
                  message={
                    problem === "wait"
                      ? tooManyAttempts(wait, language)
                      : problem && c[problem]
                  }
                />
                <Button type="submit" tone="primary" wide pending={pending}>
                  {c.save}
                </Button>
              </Fields>
            </form>
          </CardBody>
        </Card>
      </SignInPage>
    );
  }

  const newLink = (tone: "primary" | "secondary") => (
    <ButtonLink tone={tone} href="/forgot-password">
      {c.newLink}
    </ButtonLink>
  );
  const login = (
    <ButtonLink tone="primary" href="/login">
      {c.login}
    </ButtonLink>
  );
  const button = (label: string, step: typeof openRecovery) => (
    <Button tone="primary" pending={pending} onClick={() => void goOn(step)}>
      {label}
    </Button>
  );
  const actions: Record<Notice, ReactNode> = {
    ask: button(c.proceed, confirmRecovery),
    unreachable: button(c.again, openRecovery),
    expired: newLink("primary"),
    unsure: (
      <>
        {newLink("secondary")}
        {login}
      </>
    ),
    saved: login,
  };
  return (
    <Page width="narrow" busy={stage === "checking"}>
      <div role="status">
        {stage === "checking" ? (
          <EmptyState level={1} icon={LoaderCircle} title={c.checking} />
        ) : (
          <EmptyState
            level={1}
            icon={icons[stage]}
            title={c[stage].title}
            action={actions[stage]}
          >
            {c[stage].text}
          </EmptyState>
        )}
      </div>
    </Page>
  );
}
