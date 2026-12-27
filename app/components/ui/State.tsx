"use client";

import {
  CircleAlert,
  CircleCheck,
  Info,
  TriangleAlert,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useLanguage } from "../LanguageProvider";
import { Button } from "./Button";
import type { Tone } from "./Card";
import styles from "./ui.module.css";

/** Placeholder rows in the shape of the list that is about to appear. */
export function Loading({
  rows = 4,
  inCard = false,
}: {
  rows?: number;
  inCard?: boolean;
}) {
  const { language } = useLanguage();
  return (
    <div className={inCard ? undefined : styles.skeleton} role="status">
      <span className={styles.srOnly}>
        {language === "tr" ? "Yükleniyor…" : "Loading…"}
      </span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={styles.skeletonRow} aria-hidden>
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  level = 2,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  level?: 1 | 2;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className={styles.empty}>
      {Icon ? (
        <span className={styles.emptyIcon} aria-hidden>
          <Icon size={28} strokeWidth={1.6} />
        </span>
      ) : null}
      <Heading>{title}</Heading>
      {children ? <p>{children}</p> : null}
      {action ? <div className={styles.emptyAction}>{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  const { language } = useLanguage();
  const tr = language === "tr";
  return (
    <div role="alert">
      <EmptyState
        icon={WifiOff}
        title={tr ? "Bu bölüm yüklenemedi" : "This could not be loaded"}
        action={
          onRetry ? (
            <Button tone="primary" onClick={onRetry}>
              {tr ? "Yeniden dene" : "Try again"}
            </Button>
          ) : null
        }
      >
        {message ||
          (tr
            ? "Bağlantınızı kontrol edip yeniden deneyin."
            : "Check your connection and try again.")}
      </EmptyState>
    </div>
  );
}

const noteIcons: Record<Tone, LucideIcon> = {
  neutral: Info,
  info: Info,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
};

/** A message that stays on the page, with what can be done about it. */
export function Note({
  tone = "info",
  title,
  children,
  actions,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const Icon = noteIcons[tone];
  return (
    <div className={styles.note} data-tone={tone}>
      <Icon aria-hidden />
      <div className={styles.noteBody}>
        {title ? <strong>{title}</strong> : null}
        {children}
        {actions ? <div className={styles.noteActions}>{actions}</div> : null}
      </div>
    </div>
  );
}

export function Progress({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string;
}) {
  return (
    <div
      className={styles.progress}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
    >
      <span style={{ transform: `scaleX(${total ? done / total : 0})` }} />
    </div>
  );
}
