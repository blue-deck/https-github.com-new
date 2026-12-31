"use client";

import Image from "next/image";
import Link from "next/link";
import { useInstalledApp } from "../../lib/useInstalledApp";
import { useLanguage } from "../LanguageProvider";
import styles from "./site.module.css";

const copy = {
  en: { home: "BlueDeck home", dashboard: "Go to the dashboard" },
  tr: { home: "BlueDeck ana sayfası", dashboard: "Panele git" },
} as const;

/**
 * The word mark, always the way to where BlueDeck begins: the home page, and
 * in the app the dashboard.
 */
export function Logo({ first }: { first?: boolean }) {
  const c = copy[useLanguage().language];
  const installed = useInstalledApp();
  return (
    <Link
      href={installed ? "/dashboard" : "/"}
      className={styles.logo}
      aria-label={installed ? c.dashboard : c.home}
    >
      <Image
        src="/media/bluedeck-logo.webp"
        alt=""
        width={528}
        height={91}
        // It is small already.
        unoptimized
        preload={first}
      />
    </Link>
  );
}
