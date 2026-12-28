"use client";

import { useEffect, useRef, useState } from "react";
import type { Language } from "../lib/languages";
import { loadTurnstile } from "../lib/turnstileClient";
import styles from "./TurnstileWidget.module.css";

const maximumFailures = 3;
const retryIntervalMs = 1_500;
const stalledRetryMs = 20_000;

type TurnstileWidgetProps = {
  siteKey: string;
  action: string;
  /** Of the words in the box itself. */
  language: Language;
  /** Stands above the box that some people have to tick. */
  boxLabel: string;
  waitLabel: string;
  /** Somebody has been waiting for it for a while. */
  slow: boolean;
  /** The box has appeared, or has gone again. */
  onBox: (shown: boolean) => void;
  onVerify: (token: string) => void;
  onExpire: () => void;
  /** The check does not work here. The form says so and offers a new try. */
  onError: (code: string) => void;
};

/** One run of Cloudflare's check; see `useSecurityCheck`. */
export function TurnstileWidget({
  siteKey,
  action,
  language,
  boxLabel,
  waitLabel,
  slow,
  onBox,
  onVerify,
  onExpire,
  onError,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbacksRef = useRef({ onBox, onVerify, onExpire, onError });
  const widthRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<"compact" | "flexible" | null>(null);
  const [status, setStatus] = useState<"unseen" | "box" | "retrying">("unseen");

  useEffect(() => {
    callbacksRef.current = { onBox, onVerify, onExpire, onError };
  }, [onBox, onVerify, onExpire, onError]);

  useEffect(() => {
    const container = widthRef.current;
    if (!container) return;
    const measure = () =>
      setSize(
        container.getBoundingClientRect().width < 300 ? "compact" : "flexible",
      );
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!size) return;
    const widgetSize = size;
    let active = true;
    let widgetId: string | null = null;
    let verifiedAt = 0;
    let failures = 0;
    let scriptAttempts = 0;
    let retryTimer: number | undefined;
    let stalledTimer: number | undefined;

    function removeWidget() {
      if (widgetId === null) return;
      const id = widgetId;
      widgetId = null;
      try {
        window.turnstile?.remove(id);
      } catch {
        // Already removed by the provider.
      }
    }

    function giveUp(code: string) {
      if (!active) return;
      active = false;
      window.clearTimeout(stalledTimer);
      // The provider may still be running its own error callback.
      window.setTimeout(removeWidget, 0);
      setStatus("unseen");
      callbacksRef.current.onError(code);
    }

    // Turnstile reports every failed try and then starts the next one itself.
    // Only treat the check as failed once those automatic tries are used up.
    function tryFailed(code = "") {
      if (!active) return;
      verifiedAt = 0;
      failures += 1;
      if (failures >= maximumFailures) return giveUp(code);
      callbacksRef.current.onExpire();
      setStatus("retrying");
      window.clearTimeout(stalledTimer);
      stalledTimer = window.setTimeout(() => giveUp(code), stalledRetryMs);
    }

    function expired() {
      if (!active) return;
      verifiedAt = 0;
      callbacksRef.current.onExpire();
    }

    async function initialize() {
      try {
        const api = await loadTurnstile();
        if (!active || !containerRef.current) return;
        setStatus("unseen");
        widgetId = api.render(containerRef.current, {
          sitekey: siteKey,
          action,
          language,
          theme: "light",
          size: widgetSize,
          // Most people are let through without seeing anything of it.
          appearance: "interaction-only",
          retry: "auto",
          "retry-interval": retryIntervalMs,
          "refresh-expired": "auto",
          "refresh-timeout": "auto",
          callback: (token) => {
            if (!active) return;
            if (!token) return expired();
            window.clearTimeout(stalledTimer);
            verifiedAt = Date.now();
            failures = 0;
            setStatus("unseen");
            callbacksRef.current.onVerify(token);
          },
          "before-interactive-callback": () => {
            if (!active) return;
            // The checkbox is waiting for the visitor, so nothing is stalled.
            window.clearTimeout(stalledTimer);
            setStatus("box");
            callbacksRef.current.onBox(true);
          },
          "after-interactive-callback": () => {
            if (!active) return;
            setStatus("unseen");
            callbacksRef.current.onBox(false);
          },
          "expired-callback": expired,
          "timeout-callback": expired,
          "unsupported-callback": () => giveUp("unsupported"),
          "error-callback": (code) => {
            tryFailed(code);
            return true;
          },
        });
      } catch {
        if (!active) return;
        // The script may be blocked, or the connection may have been away.
        if (scriptAttempts++ > 0) return giveUp("not-loaded");
        setStatus("retrying");
        retryTimer = window.setTimeout(initialize, 1_500);
      }
    }

    function checkResumedToken() {
      if (document.visibilityState !== "visible" || !verifiedAt) return;
      if (Date.now() - verifiedAt < 300_000) return;
      expired();
      if (widgetId === null) return;
      try {
        window.turnstile?.reset(widgetId);
      } catch {
        giveUp("not-reset");
      }
    }

    callbacksRef.current.onExpire();
    callbacksRef.current.onBox(false);
    void initialize();
    document.addEventListener("visibilitychange", checkResumedToken);

    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      window.clearTimeout(stalledTimer);
      document.removeEventListener("visibilitychange", checkResumedToken);
      removeWidget();
    };
  }, [action, language, siteKey, size]);

  const label =
    status === "box"
      ? boxLabel
      : slow || status === "retrying"
        ? waitLabel
        : "";
  return (
    <div
      ref={widthRef}
      className={styles.check}
      data-size={size}
      data-unseen={!label || undefined}
    >
      {label ? <p role="status">{label}</p> : null}
      <div ref={containerRef} />
    </div>
  );
}
