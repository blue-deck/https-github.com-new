"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../ui/Button";
import { FormError } from "../ui/Form";
import styles from "./invitations.module.css";

export type Answer = "accept" | "decline";

/** Something that waits for a yes or a no. */
export function Offer({
  icon: Icon,
  title,
  text,
  hint,
  level = 2,
  yes,
  no,
  busy,
  problem,
  onAnswer,
  safety,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  /** Small print, such as until when it can be answered. */
  hint?: string;
  level?: 1 | 2;
  yes: string;
  no: string;
  /** The answer that is on its way. */
  busy: Answer | null;
  problem: string;
  onAnswer: (answer: Answer) => void;
  /** Reporting and blocking whoever sent it. */
  safety: ReactNode;
  /** What else can be done, below the answers. */
  children?: ReactNode;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <section className={styles.offer}>
      <span className={styles.icon} aria-hidden>
        <Icon size={24} strokeWidth={1.7} />
      </span>
      <div className={styles.text}>
        <Heading>{title}</Heading>
        <p>{text}</p>
        {hint ? <p className={styles.hint}>{hint}</p> : null}
        <FormError message={problem} />
        <div className={styles.answers}>
          <Button
            tone="primary"
            pending={busy === "accept"}
            disabled={busy !== null}
            onClick={() => onAnswer("accept")}
          >
            {yes}
          </Button>
          <Button
            tone="quiet"
            pending={busy === "decline"}
            disabled={busy !== null}
            onClick={() => onAnswer("decline")}
          >
            {no}
          </Button>
        </div>
        {children}
      </div>
      <div className={styles.more}>{safety}</div>
    </section>
  );
}
