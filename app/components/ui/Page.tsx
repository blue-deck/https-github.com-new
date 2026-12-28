import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { back as backwards, PageMotion, type PageStep } from "./PageMotion";
import styles from "./ui.module.css";

/** The frame of a page. Its texts bring their own translation. */
export function Page({
  children,
  width = "wide",
  busy,
  step,
}: {
  children: ReactNode;
  /** "full" is for a document that needs the whole screen, "form" for a page
      with nothing but a short form. */
  width?: "wide" | "narrow" | "full" | "form";
  busy?: boolean;
  /** For a page that has a waiting page (loading.tsx), and for that one. */
  step?: PageStep;
}) {
  return (
    <PageMotion step={step}>
      <main
        className={`bd-app-page ${styles.page}`}
        aria-busy={busy}
        data-i18n-ignore
      >
        <div className={styles.content} data-width={width}>
          {children}
        </div>
      </main>
    </PageMotion>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={styles.back} transitionTypes={backwards}>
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

/** Blocks below each other with the usual distance. */
export function Stack({ children }: { children: ReactNode }) {
  return <div className={styles.stack}>{children}</div>;
}

/** Buttons next to each other; they wrap when there is no room. */
export function ActionRow({ children }: { children: ReactNode }) {
  return <div className={styles.actionRow}>{children}</div>;
}
