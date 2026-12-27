import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import styles from "./dashboard.module.css";

/** One area of BlueDeck on the dashboard. */
export function DashboardEntry({
  href,
  title,
  description,
  icon: Icon,
  badge,
}: {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** What waits there, for example "2 to do". */
  badge?: string;
}) {
  return (
    <Link
      href={href}
      className={styles.entry}
      aria-label={badge ? `${title} (${badge})` : title}
      data-i18n-ignore
    >
      <span className={styles.entryIcon}>
        <Icon aria-hidden />
      </span>
      <div className={styles.entryCopy}>
        <h2>
          {title}
          {badge ? <span className={styles.entryBadge}>{badge}</span> : null}
        </h2>
        <p>{description}</p>
      </div>
      <span className={styles.entryArrow}>
        <ArrowRight aria-hidden />
      </span>
    </Link>
  );
}
