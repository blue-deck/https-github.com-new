import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Pill, type Tone } from "./Card";
import { LinkHint } from "./LinkHint";
import { deeper } from "./PageMotion";
import styles from "./ui.module.css";

/**
 * The places somebody can go to from here, side by side. Its children are
 * <Tile>s.
 */
export function Tiles({
  label,
  count,
  children,
}: {
  label: string;
  /** How many there are: they leave as few gaps as possible. */
  count: number;
  children: ReactNode;
}) {
  return (
    <nav aria-label={label}>
      <ul className={styles.tiles} data-columns={columnsFor(count)}>
        {children}
      </ul>
    </nav>
  );
}

export function Tile({
  href,
  icon: Icon,
  title,
  state,
  waits,
  tone = "info",
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  /** What there is, in a few words; undefined while nobody knows. */
  state: string | undefined;
  /** What waits there, such as "2 new". */
  waits?: string;
  tone?: Tone;
}) {
  return (
    <li>
      <Link href={href} className={styles.tile} transitionTypes={deeper}>
        <span className={styles.tileIcon} aria-hidden>
          <Icon />
        </span>
        <strong className={styles.tileTitle}>{title}</strong>
        {waits ? (
          <span className={styles.tileWaits}>
            <Pill tone={tone}>{waits}</Pill>
          </span>
        ) : null}
        <span className={styles.tileState}>
          {state === undefined ? <span aria-hidden /> : state}
        </span>
        <LinkHint />
      </Link>
    </li>
  );
}

/** The same places before it is known which there are. */
export function WaitingTiles({ label }: { label: string }) {
  return (
    <div role="status">
      <span className={styles.srOnly}>{label}</span>
      <ul className={styles.tiles} data-columns={4} aria-hidden>
        {Array.from({ length: 4 }, (_, place) => (
          <li key={place}>
            <div className={styles.tile}>
              <span className={styles.tileIcon} />
              <span className={styles.tileTitle} />
              <span className={styles.tileState}>
                <span />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Three or four next to each other, whichever leaves fewer gaps. */
function columnsFor(count: number) {
  const gaps = (columns: number) => (columns - (count % columns)) % columns;
  return gaps(4) < gaps(3) ? 4 : 3;
}
