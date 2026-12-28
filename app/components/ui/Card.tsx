import { ChevronRight, ExternalLink, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { LinkHint } from "./LinkHint";
import { deeper } from "./PageMotion";
import { Photo } from "./Photo";
import styles from "./ui.module.css";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

export function Card({
  title,
  actions,
  children,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      className={styles.card}
      aria-labelledby={title ? titleId : undefined}
    >
      {title ? (
        <div className={styles.cardHeader}>
          <h2 id={titleId}>{title}</h2>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function CardBody({ children }: { children: ReactNode }) {
  return <div className={styles.cardBody}>{children}</div>;
}

/** A part of a card with its own heading, such as one month of a list. */
export function CardSection({
  title,
  actions,
  children,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section className={styles.cardSection} aria-labelledby={titleId}>
      <div className={styles.cardSectionHeader}>
        <h3 id={titleId}>{title}</h3>
        {actions ? (
          <div className={styles.cardSectionActions}>{actions}</div>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** What belongs to the whole card, below its list. */
export function CardFooter({ children }: { children: ReactNode }) {
  return <div className={styles.cardFooter}>{children}</div>;
}

/** Small print inside a card. */
export function CardHint({ children }: { children: ReactNode }) {
  return <p className={styles.cardHint}>{children}</p>;
}

/** What somebody wrote, line by line as they wrote it. */
export function WrittenText({ children }: { children: string }) {
  return <p className={styles.writtenText}>{children}</p>;
}

/** A list inside a card. Its children are <Row>s. */
export function Rows({ children }: { children: ReactNode }) {
  return <ul className={styles.rows}>{children}</ul>;
}

type RowProps = {
  icon?: LucideIcon;
  /** Initials of a person instead of an icon. */
  initials?: string;
  /** The photo of a person; without one, or if it is lost, the initials. */
  photo?: string;
  tone?: Tone;
  title: ReactNode;
  detail?: ReactNode;
  trailing?: ReactNode;
};

/**
 * One line of a list. With `href` or `onClick` the whole line can be tapped;
 * `file` is the address of a file that opens in a new tab.
 */
export function Row({
  icon: Icon,
  initials,
  photo,
  tone,
  title,
  detail,
  trailing,
  ...target
}: RowProps &
  ({ href?: string } | { onClick?: () => void } | { file: string })) {
  const content = (
    <>
      {Icon || initials ? (
        <span
          className={styles.rowLeading}
          data-shape={initials ? "round" : undefined}
          data-tone={tone}
          aria-hidden
        >
          {Icon ? (
            <Icon size={20} strokeWidth={1.8} />
          ) : (
            <Photo link={photo} lazy>
              {initials}
            </Photo>
          )}
        </span>
      ) : null}
      <span className={styles.rowMain}>
        <span className={styles.rowText}>
          <span className={styles.rowTitle}>{title}</span>
          {detail ? <span className={styles.rowDetail}>{detail}</span> : null}
        </span>
        {trailing ? (
          <span className={styles.rowTrailing}>{trailing}</span>
        ) : null}
      </span>
    </>
  );

  if ("href" in target && target.href) {
    return (
      <li>
        <Link
          href={target.href}
          className={styles.row}
          transitionTypes={deeper}
        >
          {content}
          <LinkHint />
          <ChevronRight size={19} aria-hidden />
        </Link>
      </li>
    );
  }
  if ("file" in target && target.file) {
    return (
      <li>
        <a
          href={target.file}
          target="_blank"
          rel="noreferrer"
          className={styles.row}
        >
          {content}
          <ExternalLink size={17} aria-hidden />
        </a>
      </li>
    );
  }
  if ("onClick" in target && target.onClick) {
    return (
      <li>
        <button type="button" onClick={target.onClick} className={styles.row}>
          {content}
          <ChevronRight size={19} aria-hidden />
        </button>
      </li>
    );
  }
  return (
    <li>
      <div className={styles.row}>{content}</div>
    </li>
  );
}

export function Pill({
  tone = "neutral",
  icon: Icon,
  children,
}: {
  tone?: Tone;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <span className={styles.pill} data-tone={tone}>
      {Icon ? <Icon aria-hidden /> : null}
      {children}
    </span>
  );
}

/** Labels with their values, such as the details of a person. */
export function Facts({
  items,
}: {
  items: ReadonlyArray<{ label: string; value: ReactNode } | null>;
}) {
  return (
    <dl className={styles.facts}>
      {items.map((item, index) =>
        item && item.value ? (
          <div key={index}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

/** Short words that belong together, such as the skills of a person. */
export function Tags({
  groups,
}: {
  groups: ReadonlyArray<{ label: string; items: readonly string[] }>;
}) {
  const id = useId();
  return (
    <div className={styles.tagGroups}>
      {groups.map(({ label, items }, group) => (
        <div key={label}>
          <h3 id={`${id}-${group}`} className={styles.tagsLabel}>
            {label}
          </h3>
          <ul className={styles.tags} aria-labelledby={`${id}-${group}`}>
            {items.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Two letters for a person without a photo. */
export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "–";
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : ""];
  return letters
    .map((word) => Array.from(word)[0] || "")
    .join("")
    .toLocaleUpperCase("tr");
}
