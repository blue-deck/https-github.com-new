"use client";

import { Send } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useLanguage } from "../components/LanguageProvider";
import { TurnstileWidget } from "../components/TurnstileWidget";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHint } from "../components/ui/Card";
import { Field, Fields, FormActions, FormError } from "../components/ui/Form";
import { Loading, Note } from "../components/ui/State";
import { useAccountAccess } from "../lib/accountAccess";
import type { AccountSettings } from "../lib/accountSettings";
import {
  CONTACT_EMAIL,
  CONTACT_LIMITS,
  CONTACT_TOPICS,
  CONTACT_TOPIC_LABELS,
  validateContactForm,
  type ContactField,
} from "../lib/contactForm";
import { translatePhrase } from "../lib/i18n";
import { memberApi, memberApiMessage, useMemberData } from "../lib/memberApi";
import styles from "./support.module.css";

const copy = {
  en: {
    title: "Write to us",
    name: "Name and surname",
    email: "E-mail address",
    topic: "Subject",
    choose: "Choose a subject",
    message: "Your message",
    reply: (email: string) => `We answer to ${email}.`,
    send: "Send message",
    sentTitle: "We have your message",
    sent: (email: string) => `We will answer to ${email}.`,
    another: "Write another message",
    direct: "You can also write to",
    privacy: "How we handle your message",
    fields: {
      name: "Enter your name.",
      email: "Enter a valid e-mail address.",
      topic: "Choose a subject.",
      message: "Write your message.",
      language: "",
    },
    check: "Please complete the security check.",
    checkFailed:
      "The security check could not be loaded. Reload the page or write us an e-mail.",
    checkAgain: "Try the security check again",
    checking: "Trying again. One moment please.",
    tooMany: "Too many attempts. Please try again later.",
    failed:
      "Your message could not be sent. Please try again or write to info@bluedeck.app.",
  },
  tr: {
    title: "Bize yazın",
    name: "Ad ve soyad",
    email: "E-posta adresi",
    topic: "Konu",
    choose: "Konu seçin",
    message: "Mesajınız",
    reply: (email: string) => `Yanıtımızı ${email} adresine göndeririz.`,
    send: "Mesajı gönder",
    sentTitle: "Mesajınızı aldık",
    sent: (email: string) => `Yanıtımızı ${email} adresine göndereceğiz.`,
    another: "Yeni mesaj yaz",
    direct: "E-postayla da yazabilirsiniz:",
    privacy: "Mesajınızı nasıl saklıyoruz?",
    fields: {
      name: "Adınızı yazın.",
      email: "Geçerli bir e-posta adresi yazın.",
      topic: "Bir konu seçin.",
      message: "Mesajınızı yazın.",
      language: "",
    },
    check: "Lütfen güvenlik doğrulamasını tamamlayın.",
    checkFailed:
      "Güvenlik doğrulaması yüklenemedi. Sayfayı yenileyin veya bize e-posta gönderin.",
    checkAgain: "Güvenlik doğrulamasını yeniden dene",
    checking: "Yeniden deneniyor. Lütfen biraz bekleyin.",
    tooMany: "Çok fazla deneme yapıldı. Lütfen daha sonra yeniden deneyin.",
    failed:
      "Mesajınız gönderilemedi. Yeniden deneyin veya info@bluedeck.app adresine yazın.",
  },
} as const;

type Problem = "" | "check" | "checkFailed" | "tooMany" | "failed";

/** A member writes a subject and a message; a visitor also says who writes. */
export function SupportForm({ siteKey }: { siteKey: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { status } = useAccountAccess();
  const member = status === "ready";
  const { data: account } = useMemberData<AccountSettings>(
    member ? "/api/account" : null,
  );

  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  const [wrong, setWrong] = useState<ContactField>();
  const [problem, setProblem] = useState<Problem>("");
  const [refusal, setRefusal] = useState("");
  const [sending, setSending] = useState(false);
  const [sentFrom, setSentFrom] = useState("");
  // The security check loads other people's code: only for who really writes.
  const [started, setStarted] = useState(false);
  const [checkToken, setCheckToken] = useState("");
  const [checkRound, setCheckRound] = useState(0);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setProblem("");
    setRefusal("");
    const form = validateContactForm({
      // The server takes both from the account of a member.
      name: member ? "–" : name,
      email: member ? CONTACT_EMAIL : email,
      topic,
      message,
      language,
    });
    setWrong(form.ok ? undefined : form.field);
    if (!form.ok) {
      formRef.current
        ?.querySelector<HTMLElement>(`[name="${form.field}"]`)
        ?.focus();
      return;
    }
    if (!member && !checkToken) {
      setProblem(siteKey ? "check" : "checkFailed");
      return;
    }

    setSending(true);
    if (member) {
      try {
        await memberApi("/api/support", {
          method: "POST",
          body: { topic, message, language },
        });
        setSentFrom(account?.email || CONTACT_EMAIL);
        setMessage("");
      } catch (error) {
        setRefusal(memberApiMessage(error));
      }
    } else {
      const failure = await sendAsVisitor({
        ...form.value,
        captchaToken: checkToken,
      });
      setProblem(failure);
      if (!failure) {
        setSentFrom(form.value.email);
        setMessage("");
      }
      // Every check is good for one attempt.
      setCheckToken("");
      setCheckRound((round) => round + 1);
    }
    setSending(false);
  }

  if (sentFrom) {
    return (
      <Card title={c.title}>
        <CardBody>
          <div role="status">
            <Note
              tone="success"
              title={c.sentTitle}
              actions={
                <Button size="small" onClick={() => setSentFrom("")}>
                  {c.another}
                </Button>
              }
            >
              {c.sent(sentFrom)}
            </Note>
          </div>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card title={c.title}>
      {status === "checking" ? (
        <Loading rows={4} inCard />
      ) : (
        <CardBody>
          <form
            ref={formRef}
            noValidate
            onSubmit={(event) => void send(event)}
            onFocus={() => setStarted(true)}
          >
            <Fields>
              {member ? null : (
                <>
                  <Field
                    label={c.name}
                    error={wrong === "name" ? c.fields.name : ""}
                  >
                    {(control) => (
                      <input
                        {...control}
                        name="name"
                        value={name}
                        autoComplete="name"
                        maxLength={CONTACT_LIMITS.name}
                        onChange={(event) => setName(event.target.value)}
                      />
                    )}
                  </Field>
                  <Field
                    label={c.email}
                    error={wrong === "email" ? c.fields.email : ""}
                  >
                    {(control) => (
                      <input
                        {...control}
                        name="email"
                        type="email"
                        value={email}
                        autoComplete="email"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={CONTACT_LIMITS.email}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    )}
                  </Field>
                </>
              )}
              <Field
                label={c.topic}
                error={wrong === "topic" ? c.fields.topic : ""}
              >
                {(control) => (
                  <select
                    {...control}
                    name="topic"
                    value={topic}
                    onChange={(event) => setTopic(event.target.value)}
                  >
                    <option value="" disabled>
                      {c.choose}
                    </option>
                    {CONTACT_TOPICS.map((value) => (
                      <option key={value} value={value}>
                        {CONTACT_TOPIC_LABELS[language][value]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field
                label={c.message}
                hint={account ? c.reply(account.email) : undefined}
                error={wrong === "message" ? c.fields.message : ""}
              >
                {(control) => (
                  <textarea
                    {...control}
                    name="message"
                    rows={6}
                    value={message}
                    maxLength={CONTACT_LIMITS.message}
                    onChange={(event) => setMessage(event.target.value)}
                  />
                )}
              </Field>
              {started && !member && siteKey ? (
                <TurnstileWidget
                  key={checkRound}
                  siteKey={siteKey}
                  action="contact"
                  retryLabel={c.checkAgain}
                  retryingLabel={c.checking}
                  onRetry={() => setProblem("")}
                  onVerify={(token) => {
                    setCheckToken(token);
                    setProblem((now) =>
                      now === "check" || now === "checkFailed" ? "" : now,
                    );
                  }}
                  onExpire={() => setCheckToken("")}
                  onError={() => {
                    setCheckToken("");
                    setProblem((now) =>
                      now === "failed" || now === "tooMany"
                        ? now
                        : "checkFailed",
                    );
                  }}
                />
              ) : null}
              <FormError
                message={
                  refusal
                    ? translatePhrase(refusal, language)
                    : problem && c[problem]
                }
              />
              <FormActions>
                <Button
                  type="submit"
                  tone="primary"
                  icon={Send}
                  pending={sending}
                >
                  {c.send}
                </Button>
              </FormActions>
            </Fields>
          </form>
          <div className={styles.others}>
            <CardHint>
              {c.direct} <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </CardHint>
            <CardHint>
              <Link href="/privacy#retention">{c.privacy}</Link>
            </CardHint>
          </div>
        </CardBody>
      )}
    </Card>
  );
}

async function sendAsVisitor(body: Record<string, string>): Promise<Problem> {
  try {
    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    const answer = await response.json();
    if (response.ok && answer.ok === true) return "";
    if (response.status === 429) return "tooMany";
    return answer.code === "captcha_failed" ? "check" : "failed";
  } catch {
    return "failed";
  }
}
