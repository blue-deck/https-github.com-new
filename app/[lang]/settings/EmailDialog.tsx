"use client";

import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Fields, FormError } from "../../components/ui/Form";
import { Note } from "../../components/ui/State";
import { isEmailAddress } from "../../lib/emailAddress";
import { notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import { memberApi, memberApiMessage } from "../../lib/memberApi";

const copy = {
  en: {
    title: "E-mail address",
    text: "You log in with this address and receive messages there.",
    present: (email: string) => `Now: ${email}`,
    next: "New e-mail address",
    invalid: "Enter a valid e-mail address.",
    send: "Send links",
    cancel: "Cancel",
    sentTitle: "Open the links in both mailboxes",
    sentText: (email: string, next: string) =>
      `We wrote to ${email} and to ${next}. Your new address works once both links have been opened. They are valid for one hour.`,
    nothing:
      "Nothing at the new address? Check your spam folder. An address that already has a BlueDeck account cannot be used.",
    again: "Send again",
    sentAgain: "The links were sent again.",
    other: "Use another address",
    done: "Done",
  },
  tr: {
    title: "E-posta adresi",
    text: "Bu adresle giriş yapar, iletileri bu adresten alırsınız.",
    present: (email: string) => `Şu an: ${email}`,
    next: "Yeni e-posta adresi",
    invalid: "Geçerli bir e-posta adresi girin.",
    send: "Bağlantıları gönder",
    cancel: "Vazgeç",
    sentTitle: "İki posta kutusundaki bağlantıyı da açın",
    sentText: (email: string, next: string) =>
      `${email} ve ${next} adreslerine yazdık. İki bağlantı da açılınca yeni adresiniz geçerli olur. Bağlantılar bir saat çalışır.`,
    nothing:
      "Yeni adrese bir şey gelmediyse istenmeyen posta klasörüne bakın. BlueDeck hesabı olan bir adres kullanılamaz.",
    again: "Yeniden gönder",
    sentAgain: "Bağlantılar yeniden gönderildi.",
    other: "Başka adres kullan",
    done: "Tamam",
  },
} as const;

/** Asks for another address, or shows that one waits for its confirmation. */
export function EmailDialog({
  email,
  waiting,
  onClose,
  onChanged,
}: {
  email: string;
  waiting: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [sentTo, setSentTo] = useState(waiting);
  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");

  async function send(address: string) {
    if (!isEmailAddress(address)) {
      setProblem(c.invalid);
      return;
    }
    setProblem("");
    setSending(true);
    try {
      await memberApi("/api/account/email", {
        method: "POST",
        body: { email: address },
      });
      if (sentTo) notify.success(c.sentAgain);
      setSentTo(address);
      onChanged();
    } catch (error) {
      setProblem(translatePhrase(memberApiMessage(error), language));
    } finally {
      setSending(false);
    }
  }

  if (sentTo) {
    return (
      <Dialog
        title={c.title}
        busy={sending}
        onClose={onClose}
        footer={
          <>
            <Button
              tone="quiet"
              pending={sending}
              onClick={() => void send(sentTo)}
            >
              {c.again}
            </Button>
            <Button tone="primary" disabled={sending} onClick={onClose}>
              {c.done}
            </Button>
          </>
        }
      >
        <Fields>
          <Note
            tone="info"
            title={c.sentTitle}
            actions={
              <Button
                size="small"
                disabled={sending}
                onClick={() => {
                  setProblem("");
                  setSentTo(null);
                }}
              >
                {c.other}
              </Button>
            }
          >
            <p>{c.sentText(email, sentTo)}</p>
            <p>{c.nothing}</p>
          </Note>
          <FormError message={problem} />
        </Fields>
      </Dialog>
    );
  }

  return (
    <Dialog
      title={c.title}
      description={c.text}
      busy={sending}
      onClose={onClose}
      onSubmit={() => void send(value.trim().toLowerCase())}
      footer={
        <>
          <Button tone="quiet" disabled={sending} onClick={onClose}>
            {c.cancel}
          </Button>
          <Button
            type="submit"
            tone="primary"
            pending={sending}
            disabled={!value.trim()}
          >
            {c.send}
          </Button>
        </>
      }
    >
      <Fields>
        <Field label={c.next} hint={c.present(email)}>
          {(control) => (
            <input
              {...control}
              data-autofocus
              type="email"
              inputMode="email"
              value={value}
              maxLength={320}
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={(event) => setValue(event.target.value)}
            />
          )}
        </Field>
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
