"use client";

import Link from "next/link";
import { useLanguage } from "../../components/LanguageProvider";
import { areas, type AreaName } from "../../components/site/areas";
import { Pill } from "../../components/ui/Card";
import { LinkHint } from "../../components/ui/LinkHint";
import { deeper } from "../../components/ui/PageMotion";
import type { AdminOverview } from "../../lib/adminReports";
import { useMemberData, type MemberData } from "../../lib/memberApi";
import { unreadAddress, type UnreadOverview } from "../../lib/notifications";
import { areaState, type Known } from "./areaState";
import styles from "./dashboard.module.css";

const copy = {
  en: { label: "Your areas", loading: "Loading…" },
  tr: { label: "Alanlarınız", loading: "Yükleniyor…" },
} as const;

/** Every area of an account, with what there is and what waits in it. */
export function AreaTiles({
  names,
  overview,
}: {
  names: readonly AreaName[];
  overview: Known["overview"];
}) {
  const { language } = useLanguage();
  const unread = answerOf(useMemberData<UnreadOverview>(unreadAddress));
  const administration = answerOf(
    useMemberData<AdminOverview>(
      names.includes("administration") ? "/api/admin/overview" : null,
    ),
  );
  return (
    <nav aria-label={copy[language].label}>
      <ul className={styles.tiles} data-columns={columnsFor(names.length)}>
        {names.map((name) => {
          const { href, icon: Icon, [language]: title } = areas[name];
          const state = areaState(
            name,
            { overview, unread, administration },
            language,
          );
          return (
            <li key={name}>
              <Link
                href={href}
                className={styles.tile}
                transitionTypes={deeper}
              >
                <span className={styles.icon} aria-hidden>
                  <Icon />
                </span>
                <strong className={styles.title}>{title}</strong>
                {state?.waits ? (
                  <span className={styles.waits}>
                    <Pill tone="info">{state.waits}</Pill>
                  </span>
                ) : null}
                <span className={styles.state}>
                  {state ? state.text : <span aria-hidden />}
                </span>
                <LinkHint />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The same places before it is known what this account can do. */
export function WaitingTiles() {
  const { language } = useLanguage();
  return (
    <div role="status">
      <span className="sr-only">{copy[language].loading}</span>
      <ul className={styles.tiles} data-columns={4} aria-hidden>
        {Array.from({ length: 4 }, (_, place) => (
          <li key={place}>
            <div className={styles.tile}>
              <span className={styles.icon} />
              <span className={styles.title} />
              <span className={styles.state}>
                <span />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function answerOf<T>({ data, error }: MemberData<T>) {
  return data ?? (error ? null : undefined);
}

/** Three or four next to each other, whichever leaves fewer gaps. */
function columnsFor(count: number) {
  const gaps = (columns: number) => (columns - (count % columns)) % columns;
  return gaps(4) < gaps(3) ? 4 : 3;
}
