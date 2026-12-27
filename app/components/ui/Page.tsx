import { ChevronLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./ui.module.css";

/** The frame of a signed-in page. Its texts bring their own translation. */
export function Page({
  children,
  width = "wide",
  busy,
}: {
  children: ReactNode;
  /** "full" is for a document that needs the whole screen. */
  width?: "wide" | "narrow" | "full";
  busy?: boolean;
}) {
  return (
    <main
      className={`bd-app-page ${styles.page}`}
      aria-busy={busy}
      data-i18n-ignore
    >
      <div className={styles.content} data-width={width}>
        {children}
      </div>
    </main>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={styles.back}>
      <ChevronLeft size={18} aria-hidden />
      {label}
    </Link>
  );
}

export function PageHeader({
  title,
  description,
  back,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <>
      {back ? <BackLink {...back} /> : null}
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h1>{title}</h1>
          {description ? <p>{description}</p> : null}
        </div>
        {actions ? <div className={styles.headerActions}>{actions}</div> : null}
      </header>
    </>
  );
}

/** A wide photo at the top of a page. The link to it is a private one. */
export function Banner({ src, alt }: { src: string; alt: string }) {
  return (
    <div className={styles.banner}>
      <Image
        src={src}
        alt={alt}
        fill
        unoptimized
        priority
        sizes="(max-width: 1120px) 100vw, 1120px"
      />
    </div>
  );
}

/** Blocks below each other with the usual distance. */
export function Stack({ children }: { children: ReactNode }) {
  return <div className={styles.stack}>{children}</div>;
}

/** Buttons next to each other; they wrap when there is no room. */
export function ActionRow({ children }: { children: ReactNode }) {
  return <div className={styles.actionRow}>{children}</div>;
}
