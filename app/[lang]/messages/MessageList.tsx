"use client";

import { ChevronDown } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button, TextButton } from "../../components/ui/Button";
import { formatNearDay, formatTime } from "../../lib/dates";
import { translatePhrase } from "../../lib/i18n";
import type { Message } from "../../lib/messages";
import styles from "./messages.module.css";
import type { OutgoingMessage } from "./outbox";

const copy = {
  en: {
    older: "Show older messages",
    olderFailed: "Older messages could not be loaded. Try again",
    start: (name: string) => `Your conversation with ${name} begins here.`,
    careful:
      "Never send money, passwords or card details. If somebody asks for them, report it.",
    you: "You",
    sending: "Sending…",
    failed: "Not sent.",
    again: "Try again",
    edit: "Edit",
    news: "New message",
  },
  tr: {
    older: "Eski mesajları göster",
    olderFailed: "Eski mesajlar yüklenemedi. Yeniden dene",
    start: (name: string) => `${name} ile yazışmanız burada başlıyor.`,
    careful:
      "Kimseye para, şifre veya kart bilgisi göndermeyin. İsteyen olursa bize şikâyet edin.",
    you: "Siz",
    sending: "Gönderiliyor…",
    failed: "Gönderilemedi.",
    again: "Yeniden dene",
    edit: "Düzenle",
    news: "Yeni mesaj",
  },
} as const;

/** How far from the end somebody may be and still follow the conversation. */
const nearEnd = 120;

function isAtEnd() {
  const page = document.documentElement;
  return page.scrollHeight - window.innerHeight - window.scrollY < nearEnd;
}

function scrollToEnd() {
  window.scrollTo({
    top: document.documentElement.scrollHeight,
    behavior: "instant",
  });
}

export function MessageList({
  name,
  messages,
  outgoing,
  more,
  older,
  onLoadOlder,
  onSendAgain,
  onEdit,
}: {
  name: string;
  messages: Message[];
  outgoing: readonly OutgoingMessage[];
  more: boolean;
  older: "" | "loading" | "failed";
  onLoadOlder: () => void;
  onSendAgain: () => void;
  onEdit: (message: OutgoingMessage) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const first = messages[0]?.id || 0;
  const last = messages.at(-1);
  const lastId = last?.id || 0;
  // The last message that was there when somebody scrolled up to read; null
  // while they follow the conversation at its end.
  const [leftAt, setLeftAt] = useState<number | null>(null);
  const [openedAt] = useState(lastId);
  const latest = useRef(lastId);
  const before = useRef({ first, height: 0 });
  const following = leftAt === null;
  // What waits leaves together: one reason and one button are enough for it.
  const lastWaiting = outgoing.findLast(
    (message) => message.problem && !message.refused,
  );

  // Whoever writes wants to see the message, wherever they were reading.
  const [waiting, setWaiting] = useState(outgoing.length);
  if (outgoing.length !== waiting) {
    setWaiting(outgoing.length);
    if (outgoing.length > waiting) setLeftAt(null);
  }

  useLayoutEffect(() => {
    const height = document.documentElement.scrollHeight;
    const added = height - before.current.height;
    if (before.current.first > first && first) {
      // Older messages came in above: what was being read stays in its place.
      window.scrollBy({ top: added, behavior: "instant" });
    } else if (following) {
      scrollToEnd();
    }
    latest.current = lastId;
    before.current = { first, height };
  }, [first, lastId, outgoing, following]);

  useEffect(() => {
    // The router scrolls a new page to its top; a conversation starts below.
    const frame = window.requestAnimationFrame(scrollToEnd);
    const onScroll = () => {
      const end = isAtEnd();
      setLeftAt((current) => (end ? null : (current ?? latest.current)));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    // The keyboard of a phone makes the window smaller, and a phone that is
    // turned gives the same messages another height.
    const onResize = () => {
      before.current.height = document.documentElement.scrollHeight;
      if (following) scrollToEnd();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [following]);

  return (
    <div className={styles.messages}>
      {more ? (
        <div className={styles.older}>
          <Button
            tone="quiet"
            size="small"
            pending={older === "loading"}
            onClick={onLoadOlder}
          >
            {older === "failed" ? c.olderFailed : c.older}
          </Button>
        </div>
      ) : (
        <div className={styles.start}>
          <p>{c.start(name)}</p>
          <p>{c.careful}</p>
        </div>
      )}
      <ol className={styles.list}>
        {messages.map((message, index) => {
          const day = formatNearDay(message.at, language);
          const newDay =
            index === 0 ||
            formatNearDay(messages[index - 1].at, language) !== day;
          return (
            <Fragment key={message.id}>
              {newDay ? <li className={styles.day}>{day}</li> : null}
              <li
                className={styles.message}
                data-mine={message.mine || undefined}
              >
                <p className={styles.bubble}>
                  <span className={styles.srOnly}>
                    {message.mine ? c.you : name}:{" "}
                  </span>
                  {message.text}
                  <time dateTime={message.at}>
                    {formatTime(message.at, language)}
                  </time>
                </p>
              </li>
            </Fragment>
          );
        })}
        {outgoing.map((message) => (
          <li key={message.key} className={styles.message} data-mine>
            <p
              className={styles.bubble}
              data-state={message.problem ? "failed" : "sending"}
            >
              <span className={styles.srOnly}>{c.you}: </span>
              {message.text}
              {message.problem ? null : <small>{c.sending}</small>}
            </p>
            {message.problem ? (
              <div className={styles.problem}>
                <p role="alert">
                  {c.failed}{" "}
                  {message.refused || message === lastWaiting
                    ? translatePhrase(message.problem, language)
                    : null}
                </p>
                <span>
                  {message === lastWaiting ? (
                    <TextButton onClick={onSendAgain}>{c.again}</TextButton>
                  ) : null}
                  <TextButton onClick={() => onEdit(message)}>
                    {c.edit}
                  </TextButton>
                </span>
              </div>
            ) : null}
          </li>
        ))}
      </ol>
      <p className={styles.srOnly} role="status">
        {last && !last.mine && last.id > openedAt
          ? `${name}: ${last.text}`
          : ""}
      </p>
      {leftAt !== null && last && !last.mine && last.id > leftAt ? (
        <div className={styles.news}>
          <Button tone="primary" size="small" onClick={() => setLeftAt(null)}>
            {c.news}
            <ChevronDown aria-hidden />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
