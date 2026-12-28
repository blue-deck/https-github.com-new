"use client";

import { useEffect, useState, type ReactNode } from "react";
import { photoInSize, type PhotoSize } from "../../lib/photoSizes";
import styles from "./ui.module.css";

const secondsUntilNextTry = 8;

/**
 * A photo in this size, or nothing while it cannot be loaded: there is no
 * connection, or its link has ended. It is asked for again after a moment and
 * when the connection is back; until it is there, its stand-in stays.
 */
export function usePhoto(link: string | null | undefined, size: PhotoSize) {
  const source = photoInSize(link || "", size);
  const [lost, setLost] = useState("");
  const missing = Boolean(source) && source === lost;

  useEffect(() => {
    if (!missing) return;
    const again = () => {
      const photo = new Image();
      photo.onload = () => setLost("");
      photo.src = source;
    };
    const clock = window.setTimeout(again, secondsUntilNextTry * 1_000);
    window.addEventListener("online", again);
    return () => {
      window.clearTimeout(clock);
      window.removeEventListener("online", again);
    };
  }, [missing, source]);

  return {
    link: missing ? "" : source,
    onError: () => setLost(source),
  };
}

/** A private photo. What is inside stands there while it cannot be shown. */
export function Photo({
  link,
  size = "small",
  alt = "",
  className,
  lazy = false,
  children = null,
}: {
  link: string | null | undefined;
  size?: PhotoSize;
  alt?: string;
  className?: string;
  lazy?: boolean;
  children?: ReactNode;
}) {
  const photo = usePhoto(link, size);
  if (!photo.link) return children;
  return (
    <img
      className={className}
      src={photo.link}
      alt={alt}
      loading={lazy ? "lazy" : undefined}
      decoding="async"
      onError={photo.onError}
    />
  );
}

/** A wide photo at the top of a page. It leaves no gap when it is missing. */
export function Banner({ link, alt }: { link: string; alt: string }) {
  const photo = usePhoto(link, "large");
  if (!photo.link) return null;
  return (
    <div className={styles.banner}>
      <img
        src={photo.link}
        alt={alt}
        decoding="async"
        fetchPriority="high"
        onError={photo.onError}
      />
    </div>
  );
}
