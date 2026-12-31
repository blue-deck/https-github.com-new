"use client";

import Link from "next/link";
import type { AccountCapabilities } from "../../lib/accountCapabilities";
import { useSitePath } from "../../lib/useSitePath";
import { useLanguage } from "../LanguageProvider";
import { isCurrent, placeOf, type AreaName } from "./areas";
import styles from "./site.module.css";

/** Links below each other in a menu at the side. */
export function MenuList({
  label,
  names,
  capabilities = null,
  news = {},
  onLeave,
}: {
  label: string;
  names: readonly AreaName[];
  /** For a member: with a single yacht the way leads right to it. */
  capabilities?: AccountCapabilities | null;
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
          const {
            href,
            icon: Icon,
            [language]: text,
          } = placeOf(name, capabilities);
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
