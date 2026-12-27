"use client";

import { ArrowRight, LoaderCircle, LockKeyhole, Ship, WifiOff } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { withTimeout } from "../../lib/withTimeout";
import { loadYachtAccess, type YachtAccess } from "../../lib/yachtAccess";
import styles from "../yachts.module.css";

const copy = {
  en: {
    checking: "Opening the yacht…",
    errorTitle: "The yacht could not be opened",
    errorHelp: "Check your connection and try again.",
    retry: "Try again",
    crewTitle: "This area is for the captain",
    crewHelp:
      "You are part of this yacht's crew. Your tasks and checklists are in My Deck.",
    openMyDeck: "Open My Deck",
    noneTitle: "Yacht not found",
    noneHelp: "This yacht does not exist, or your account has no access to it.",
    openDashboard: "Open dashboard",
  },
  tr: {
    checking: "Yat açılıyor…",
    errorTitle: "Yat açılamadı",
    errorHelp: "Bağlantınızı kontrol edip yeniden deneyin.",
    retry: "Yeniden dene",
    crewTitle: "Bu bölüm kaptana ait",
    crewHelp:
      "Bu yatın ekibindesiniz. Görevleriniz ve kontrol listeleriniz My Deck sayfasında.",
    openMyDeck: "My Deck’i aç",
    noneTitle: "Yat bulunamadı",
    noneHelp: "Böyle bir yat yok ya da hesabınızın bu yata erişimi bulunmuyor.",
    openDashboard: "Panele dön",
  },
} as const;

type Entrance = { yachtId: string; access: YachtAccess | "error" };

export default function YachtAppLayout({ children }: { children: ReactNode }) {
  const params = useParams();
  const pathname = usePathname();
  const { language } = useLanguage();
  const c = copy[language];
  const yachtId = String(params?.id || "");
  const [entrance, setEntrance] = useState<Entrance | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    withTimeout(
      loadYachtAccess(yachtId),
      12_000,
      "Yacht access check timed out.",
    )
      .then((access) => {
        if (!active) return;
        if (access === "signed-out") {
          window.location.replace(
            `/login?next=${encodeURIComponent(pathname || `/yachts/${yachtId}`)}`,
          );
          return;
        }
        setEntrance({ yachtId, access });
      })
      .catch((error: unknown) => {
        console.error("Yacht access could not be checked", error);
        if (!active) return;
        // A dropped connection must not take an open page away.
        setEntrance((current) =>
          current?.yachtId === yachtId && current.access === "owner"
            ? current
            : { yachtId, access: "error" },
        );
      });

    return () => {
      active = false;
    };
  }, [attempt, pathname, yachtId]);

  const access = entrance?.yachtId === yachtId ? entrance.access : null;

  if (access === "owner") {
    return (
      <div className="bd-yacht-portal min-h-screen text-slate-900">
        <div className="bd-main-column">
          <div className="bd-yacht-page-content bd-private-workspace">
            {children}
          </div>
        </div>
      </div>
    );
  }

  return (
    <main
      className={`bd-app-page bd-ocean-shell bd-page-gutter ${styles.page}`}
      aria-busy={access === null}
      data-i18n-ignore
    >
      <div className={`bd-ocean-content ${styles.content}`}>
        {access === null ? (
          <div className={styles.loading} role="status">
            <LoaderCircle className={styles.spinner} size={22} aria-hidden />
            {c.checking}
          </div>
        ) : access === "error" ? (
          <section className={styles.empty} role="alert">
            <span className={styles.emptyIcon}>
              <WifiOff size={32} strokeWidth={1.5} aria-hidden />
            </span>
            <h1>{c.errorTitle}</h1>
            <p>{c.errorHelp}</p>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => {
                setEntrance(null);
                setAttempt((current) => current + 1);
              }}
            >
              {c.retry}
            </button>
          </section>
        ) : access === "crew" ? (
          <section className={styles.empty}>
            <span className={styles.emptyIcon}>
              <Ship size={34} strokeWidth={1.4} aria-hidden />
            </span>
            <h1>{c.crewTitle}</h1>
            <p>{c.crewHelp}</p>
            <Link href="/crew/tasks" className={styles.primaryButton}>
              {c.openMyDeck}
              <ArrowRight size={18} aria-hidden />
            </Link>
          </section>
        ) : (
          <section className={styles.empty}>
            <span className={styles.emptyIcon}>
              <LockKeyhole size={32} strokeWidth={1.5} aria-hidden />
            </span>
            <h1>{c.noneTitle}</h1>
            <p>{c.noneHelp}</p>
            <Link href="/dashboard" className={styles.primaryButton}>
              {c.openDashboard}
              <ArrowRight size={18} aria-hidden />
            </Link>
          </section>
        )}
      </div>
    </main>
  );
}
