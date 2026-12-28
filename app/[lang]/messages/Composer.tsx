"use client";

import { SendHorizontal } from "lucide-react";
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { messageLimit } from "../../lib/messages";
import styles from "./messages.module.css";

const copy = {
  en: { write: "Write a message", send: "Send" },
  tr: { write: "Mesaj yazın", send: "Gönder" },
} as const;

/** True for a mouse or a trackpad, and so most likely a real keyboard. */
function hasKeyboard() {
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/** The field below a conversation. It grows with what is being written. */
export function Composer({
  text,
  onChange,
  onSend,
}: {
  text: string;
  onChange: (text: string) => void;
  onSend: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const ready = Boolean(text.trim());
  const left = messageLimit - text.length;

  useEffect(() => {
    // On a phone this would open the keyboard before anything was read.
    if (hasKeyboard()) fieldRef.current?.focus({ preventScroll: true });
  }, []);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (ready) onSend();
    fieldRef.current?.focus({ preventScroll: true });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      !hasKeyboard()
    ) {
      return;
    }
    event.preventDefault();
    submit();
  }

  return (
    <form className={styles.composer} onSubmit={submit} data-bottom-bar>
      <div className={styles.field} data-text={text}>
        <textarea
          ref={fieldRef}
          rows={1}
          value={text}
          maxLength={messageLimit}
          placeholder={c.write}
          aria-label={c.write}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
        />
      </div>
      <button
        type="submit"
        className={styles.send}
        disabled={!ready}
        aria-label={c.send}
        title={c.send}
        // The field keeps the focus, so the keyboard of a phone stays open.
        onPointerDown={(event) => event.preventDefault()}
      >
        <SendHorizontal aria-hidden />
      </button>
      {left <= 200 ? (
        <p className={styles.left} aria-live="polite">
          {messageLimit - left} / {messageLimit}
        </p>
      ) : null}
    </form>
  );
}
