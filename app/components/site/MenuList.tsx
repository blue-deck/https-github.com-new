"use client";

import Link from "next/link";
import { useSitePath } from "../../lib/useSitePath";
import { useLanguage } from "../LanguageProvider";
import { areas, isCurrent, type AreaName } from "./areas";
import styles from "./site.module.css";

/** Links below each other in a menu at the side. */
export function MenuList({
  label,
  names,
  news = {},
  onLeave,
}: {
  label: string;
  names: readonly AreaName[];
  /** How much is new, and what that is called. */
  news?: Partial<Record<AreaName, { count: number; label: string }>>;
  onLeave: () => void;
}) {
  const { language } = useLanguage();
  const pathname = useSitePath();
  return (
    <nav aria-label={label}>
      <ul className={styles.menu}>
        {names.map((name) => {
          const { href, icon: Icon, [language]: text } = areas[name];
          const waiting = news[name];
          return (
            <li key={name}>
              <Link
                href={href}
                aria-current={isCurrent(pathname, name) ? "page" : undefined}
                onClick={onLeave}
              >
                <Icon aria-hidden />
                <span>{text}</span>
                {waiting?.count ? (
                  <strong aria-label={waiting.label}>{waiting.count}</strong>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
