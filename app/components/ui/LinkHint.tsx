"use client";

import { useLinkStatus } from "next/link";
import styles from "./ui.module.css";

/**
 * Goes into a link: a thin line that runs along the bottom of what was
 * pressed while its page takes a moment.
 */
export function LinkHint() {
  const { pending } = useLinkStatus();
  return (
    <span
      className={styles.linkHint}
      data-pending={pending || undefined}
      aria-hidden
    />
  );
}
