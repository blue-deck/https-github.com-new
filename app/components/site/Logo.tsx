"use client";

import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "../LanguageProvider";
import styles from "./site.module.css";

/** The word mark, always the way to the home page. */
export function Logo({ first }: { first?: boolean }) {
  const { language } = useLanguage();
  return (
    <Link
      href="/"
      className={styles.logo}
      aria-label={language === "tr" ? "BlueDeck ana sayfası" : "BlueDeck home"}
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
