"use client";

import { useEffect, useRef, useState } from "react";
import { loadTurnstile } from "../lib/turnstileClient";

const maximumFailures = 3;
const retryIntervalMs = 1_500;
const stalledRetryMs = 20_000;

type TurnstileWidgetProps = {
  siteKey: string;
  action?: string;
  className?: string;
  theme?: "light" | "dark" | "auto";
  size?: "normal" | "compact" | "flexible";
  retryLabel?: string;
  retryingLabel?: string;
  onVerify: (token: string) => void;
  onExpire: () => void;
  onError: () => void;
  onRetry?: () => void;
};

export function TurnstileWidget({
  siteKey,
  action = "forgot_password",
  className = "",
  theme = "light",
  size,
  retryLabel = "Retry security check",
  retryingLabel = "Checking again. Please wait a moment.",
  onVerify,
  onExpire,
  onError,
  onRetry,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbacksRef = useRef({ onVerify, onExpire, onError, onRetry });
  const widthRef = useRef<HTMLDivElement | null>(null);
  const [responsiveSize, setResponsiveSize] = useState<"compact" | "flexible" | null>(null);
  const resolvedSize = size ?? responsiveSize;
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"idle" | "retrying" | "failed">("idle");
  const [failureCode, setFailureCode] = useState("");

  useEffect(() => {
    callbacksRef.current = { onVerify, onExpire, onError, onRetry };
  }, [onVerify, onExpire, onError, onRetry]);

  useEffect(() => {
    if (size || !widthRef.current) return;
    const container = widthRef.current;
    const measure = () => setResponsiveSize(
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
  }, [size]);

  useEffect(() => {
    if (!resolvedSize) return;
    const widgetSize = resolvedSize;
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
      try { window.turnstile?.remove(id); } catch { /* Already removed by the provider. */ }
    }

    function giveUp() {
      if (!active) return;
      active = false;
      window.clearTimeout(stalledTimer);
      // The provider may still be running its own error callback.
      window.setTimeout(removeWidget, 0);
      setStatus("failed");
      callbacksRef.current.onError();
    }

    // Turnstile reports every failed try and then starts the next one itself.
    // Only treat the check as failed once those automatic tries are used up.
    function tryFailed(code?: string) {
      if (!active) return;
      verifiedAt = 0;
      failures += 1;
      setFailureCode(code ?? "");
      if (failures >= maximumFailures) return giveUp();
      callbacksRef.current.onExpire();
      setStatus("retrying");
      window.clearTimeout(stalledTimer);
      stalledTimer = window.setTimeout(giveUp, stalledRetryMs);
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
        setStatus("idle");
        widgetId = api.render(containerRef.current, {
          sitekey: siteKey,
          action,
          theme,
          size: widgetSize,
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
            setStatus("idle");
            callbacksRef.current.onVerify(token);
          },
          "before-interactive-callback": () => {
            if (!active) return;
            // The checkbox is waiting for the visitor, so nothing is stalled.
            window.clearTimeout(stalledTimer);
            setStatus("idle");
          },
          "expired-callback": expired,
          "timeout-callback": expired,
          "unsupported-callback": giveUp,
          "error-callback": (code) => {
            tryFailed(code);
            return true;
          },
        });
      } catch {
        if (!active) return;
        // Retry a transient script/render failure once; the visible retry action
        // remains available if a blocker or offline connection persists.
        if (scriptAttempts++ > 0) return giveUp();
        setStatus("retrying");
        retryTimer = window.setTimeout(initialize, 1_500);
      }
    }

    function checkResumedToken() {
      if (document.visibilityState !== "visible" || !verifiedAt) return;
      if (Date.now() - verifiedAt < 300_000) return;
      expired();
      if (widgetId !== null) {
        try { window.turnstile?.reset(widgetId); } catch { giveUp(); }
      }
    }

    callbacksRef.current.onExpire();
    void initialize();
    document.addEventListener("visibilitychange", checkResumedToken);

    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      window.clearTimeout(stalledTimer);
      document.removeEventListener("visibilitychange", checkResumedToken);
      removeWidget();
    };
  }, [action, siteKey, theme, resolvedSize, attempt]);

  return (
    <div ref={widthRef} className={className} style={{ contain: "inline-size" }}>
      <div ref={containerRef} style={resolvedSize === "compact" ? { width: 150, marginInline: "auto" } : undefined} />
      {status === "retrying" && (
        <p role="status" className="mt-2 text-xs leading-5 text-slate-600">{retryingLabel}</p>
      )}
      {status === "failed" && (
        <div className="flex flex-wrap items-center gap-x-2">
          <button
            type="button"
            onClick={() => {
              callbacksRef.current.onExpire();
              callbacksRef.current.onRetry?.();
              setFailureCode("");
              setStatus("retrying");
              setAttempt((value) => value + 1);
            }}
            className="bd-focus min-h-11 rounded-lg px-2 text-sm font-semibold text-cyan-800 underline underline-offset-4"
          >
            {retryLabel}
          </button>
          {failureCode && <span className="text-xs text-slate-500">({failureCode})</span>}
        </div>
      )}
    </div>
  );
}
