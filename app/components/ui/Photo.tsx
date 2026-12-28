"use client";

import { useEffect, useState, type ReactNode } from "react";
import { giveUpLink } from "../../lib/steadyLinks";
import styles from "./ui.module.css";

/**
 * The link of a private photo, or nothing while it cannot be loaded: the link
 * has ended, or there is no connection. It is tried again when the connection
 * is back, and when the page is brought up to date.
 */
export function usePhoto(link: string | null | undefined) {
  const [lost, setLost] = useState("");
  const missing = Boolean(link) && link === lost;

  useEffect(() => {
    if (!missing) return;
    const again = () => setLost("");
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [missing]);

  return {
    link: missing ? "" : link || "",
    onError: () => {
      setLost(link || "");
      giveUpLink(link || "");
    },
  };
}

/** A private photo. What is inside stands there while it cannot be shown. */
export function Photo({
  link,
  alt = "",
  className,
  lazy = false,
  children = null,
}: {
  link: string | null | undefined;
  alt?: string;
  className?: string;
  lazy?: boolean;
  children?: ReactNode;
}) {
  const photo = usePhoto(link);
  if (!photo.link) return children;
  return (
    <img
      className={className}
      src={photo.link}
      alt={alt}
      loading={lazy ? "lazy" : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={photo.onError}
    />
  );
}

/** A wide photo at the top of a page. It leaves no gap when it is missing. */
export function Banner({ link, alt }: { link: string; alt: string }) {
  const photo = usePhoto(link);
  if (!photo.link) return null;
  return (
    <div className={styles.banner}>
      <img
        src={photo.link}
        alt={alt}
        decoding="async"
        fetchPriority="high"
        referrerPolicy="no-referrer"
        onError={photo.onError}
      />
    </div>
  );
}
