"use client";

import { Ship } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Photo } from "../../../components/ui/Photo";
import { localDay } from "../../../lib/checklists";
import { useMemberData } from "../../../lib/memberApi";
import { useSitePath } from "../../../lib/useSitePath";
import type { YachtOverview } from "../../../lib/yachtOverview";
import styles from "./frame.module.css";
import { moduleCount, modulesFor, yachtModules } from "./modules";

const copy = {
  en: { menu: "Parts of this yacht", open: "open" },
  tr: { menu: "Bu yatın bölümleri", open: "açık" },
} as const;

/** Where the overview of a yacht comes from; one answer serves every part. */
export function yachtAddress(yachtId: string) {
  return `/api/yachts/${yachtId}?today=${localDay()}`;
}

/**
 * On a wide screen the parts of a yacht stay beside whatever is open. On a
 * phone they are on the page of the yacht, one step back.
 */
export function YachtFrame({ children }: { children: ReactNode }) {
  const yachtId = String(useParams()?.id || "");
  const { language } = useLanguage();
  const c = copy[language];
  const pathname = useSitePath();
  const { data } = useMemberData<YachtOverview>(yachtAddress(yachtId));
  const base = `/yachts/${yachtId}`;

  return (
    <div className={styles.frame}>
      {data ? (
        <aside className={styles.side}>
          <div className={styles.menu}>
            <div className={styles.yacht}>
              <span className={styles.photo}>
                <Photo link={data.yacht.photoUrl}>
                  <Ship aria-hidden />
                </Photo>
              </span>
              <strong>{data.yacht.name}</strong>
            </div>
            <nav aria-label={c.menu}>
              {modulesFor(data.place).map((name) => {
                const {
                  path,
                  icon: Icon,
                  [language]: label,
                } = yachtModules[name];
                const state = moduleCount(name, data);
                const href = `${base}${path}`;
                const current = path
                  ? pathname === href || pathname.startsWith(`${href}/`)
                  : pathname === base;
                return (
                  <Link
                    key={name}
                    href={href}
                    aria-current={current ? "page" : undefined}
                  >
                    <Icon aria-hidden />
                    <span>{label}</span>
                    {state?.count ? (
                      <em data-tone={state.tone}>
                        {state.count}
                        <span className="sr-only"> {c.open}</span>
                      </em>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>
      ) : null}
      <div className={styles.page}>{children}</div>
    </div>
  );
}
