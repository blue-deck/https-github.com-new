"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { noteBrowserProblem } from "../lib/browserErrors";
import { useLanguage } from "./LanguageProvider";
import { TurnstileWidget } from "./TurnstileWidget";

const copy = {
  en: {
    box: "Tick the box to continue.",
    trying: "The security check takes a little longer. One moment please.",
    failed:
      "The security check did not work. Please try again. If it keeps failing, turn off your VPN or ad blocker, or use another browser.",
  },
  tr: {
    box: "Devam etmek için kutuyu işaretleyin.",
    trying: "Güvenlik kontrolü biraz uzun sürüyor. Lütfen bekleyin.",
    failed:
      "Güvenlik kontrolü yapılamadı. Lütfen yeniden deneyin. Sorun sürerse VPN’i veya reklam engelleyiciyi kapatın ya da başka bir tarayıcı kullanın.",
  },
} as const;

/** How long somebody waits before they are told, and at most. */
const quietMs = 5_000;
const patienceMs = 20_000;

/**
 * Cloudflare's check that a person sends a form. It works unseen; `widget`
 * only shows something when somebody has to tick a box. Without a `siteKey`,
 * as on a developer's computer, there is no check.
 */
export function useSecurityCheck(
  siteKey: string,
  action: string,
  atOnce = false,
) {
  const { language } = useLanguage();
  const c = copy[language];
  const [started, setStarted] = useState(atOnce);
  const [round, setRound] = useState(0);
  const [asked, setAsked] = useState(false);
  const [box, setBox] = useState(false);
  const [slow, setSlow] = useState(false);
  const token = useRef("");
  const failed = useRef(false);
  const waiting = useRef<((pass: string | null) => void) | null>(null);

  const settle = useCallback((pass: string | null) => {
    const answer = waiting.current;
    waiting.current = null;
    setAsked(false);
    setSlow(false);
    answer?.(pass);
  }, []);

  const fail = useCallback(
    (code: string) => {
      // The check itself can give up after nobody has waited for it any more.
      if (failed.current) return;
      failed.current = true;
      token.current = "";
      noteBrowserProblem(`Security check failed (${code})`);
      settle(null);
    },
    [settle],
  );

  useEffect(() => {
    // Whoever has a box to tick can take their time. Otherwise nobody waits
    // for ever: a blocker can keep the check from ever saying anything.
    if (!asked || box) return;
    const hint = window.setTimeout(() => setSlow(true), quietMs);
    const end = window.setTimeout(() => fail("no-answer"), patienceMs);
    return () => {
      window.clearTimeout(hint);
      window.clearTimeout(end);
    };
  }, [asked, box, fail]);

  function renew() {
    token.current = "";
    failed.current = false;
    setBox(false);
    setRound((now) => now + 1);
  }

  return {
    /** Lets the check begin while somebody is still typing. */
    start() {
      setStarted(true);
    },
    /** A pass for one request, or null when the check does not work here. */
    pass(): Promise<string | null> {
      if (!siteKey || token.current) return Promise.resolve(token.current);
      if (failed.current) renew();
      setStarted(true);
      setAsked(true);
      return new Promise((resolve) => {
        waiting.current = resolve;
      });
    },
    /** Every pass is good for one request: get the next one ready. */
    renew,
    failure: c.failed,
    widget:
      siteKey && started ? (
        <TurnstileWidget
          key={round}
          siteKey={siteKey}
          action={action}
          language={language}
          boxLabel={c.box}
          waitLabel={c.trying}
          slow={slow}
          onBox={setBox}
          onVerify={(pass) => {
            token.current = pass;
            failed.current = false;
            settle(pass);
          }}
          onExpire={() => {
            token.current = "";
          }}
          onError={fail}
        />
      ) : null,
  };
}
