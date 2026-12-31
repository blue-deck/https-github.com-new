import { ArrowRight, Check, ChevronDown, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./blocks.module.css";

/** A part of a page for reading: its title, and the text beside it. */
export function TextSection({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={styles.section}>
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

export type Feature = {
  icon: LucideIcon;
  title: string;
  text: string;
  link?: { href: string; label: string };
};

/** What there is, side by side. */
export function Features({
  items,
  level: Heading = "h3",
  columns = 2,
}: {
  items: Feature[];
  level?: "h2" | "h3";
  /** How many stand side by side where there is room. */
  columns?: 2 | 3;
}) {
  return (
    <ul className={styles.features} data-columns={columns}>
      {items.map(({ icon: Icon, title, text, link }) => (
        <li key={title}>
          <span className={styles.icon}>
            <Icon aria-hidden />
          </span>
          <Heading>{title}</Heading>
          <p>{text}</p>
          {link ? (
            <Link href={link.href} className={styles.more}>
              {link.label}
              <ArrowRight aria-hidden />
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** What each word means, or what applies to whom. */
export function Explained({
  items,
}: {
  items: Array<{ title: string; text: string }>;
}) {
  return (
    <dl className={styles.explained}>
      {items.map(({ title, text }) => (
        <div key={title}>
          <dt>{title}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CheckList({ items }: { items: readonly string[] }) {
  return (
    <ul className={styles.checks}>
      {items.map((item) => (
        <li key={item}>
          <Check aria-hidden />
          {item}
        </li>
      ))}
    </ul>
  );
}

/** What to do, one after the other. */
export function Steps({
  items,
}: {
  items: ReadonlyArray<{ title: string; text: string }>;
}) {
  return (
    <ol className={styles.steps}>
      {items.map(({ title, text }) => (
        <li key={title}>
          <div>
            <strong>{title}</strong>
            <p>{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export type Question = {
  question: string;
  answer: string;
  link?: { href: string; label: string };
};

/** Questions that open with a tap; they belong into a card. */
export function Questions({ items }: { items: readonly Question[] }) {
  return items.map(({ question, answer, link }) => (
    <details key={question} className={styles.question}>
      <summary>
        {question}
        <ChevronDown size={18} aria-hidden />
      </summary>
      <p>{answer}</p>
      {link ? <Link href={link.href}>{link.label}</Link> : null}
    </details>
  ));
}

/** Words beside a picture on navy: the one strong accent of a page. */
export function Showcase({
  level: Heading = "h2",
  title,
  text,
  action,
  children,
}: {
  level?: "h1" | "h2";
  title: string;
  text: string;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={styles.showcase} data-on-dark>
      <div className={styles.words}>
        <Heading>{title}</Heading>
        <p>{text}</p>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The way on at the end of a page. */
export function ClosingCall({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.closing}>
      <div>
        <h2>{title}</h2>
        {text ? <p>{text}</p> : null}
      </div>
      <div className={styles.closingActions}>{children}</div>
    </section>
  );
}
