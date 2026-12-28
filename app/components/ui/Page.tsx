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
  translated = true,
}: {
  children: ReactNode;
  /** "full" is for a document that needs the whole screen, "form" for a page
      with nothing but a short form. */
  width?: "wide" | "narrow" | "full" | "form";
  busy?: boolean;
  /** For a page that has a waiting page (loading.tsx), and for that one. */
  step?: PageStep;
  /** False when the texts still go through the shared phrase dictionary. */
  translated?: boolean;
}) {
  return (
    <PageMotion step={step}>
      <main
        className={`bd-app-page ${styles.page}`}
        aria-busy={busy}
        data-i18n-ignore={translated || undefined}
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
    <Link
      href={href}
      className={styles.back}
      // On a phone the first tab at the bottom leads there already.
      data-to-dashboard={href === "/dashboard" || undefined}
      transitionTypes={backwards}
    >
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
  size,
}: {
  title: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  /** "large" is for a page that everybody reads. */
  size?: "large";
}) {
  return (
    <>
      {back ? <BackLink {...back} /> : null}
      <header className={styles.header} data-size={size}>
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

/**
 * A page about one thing: its head, everything about it, and beside both what
 * can be done with it. Where there is no room for two columns, that part
 * follows the head (`sideFirst`) or stands at the end.
 */
export function Columns({
  head,
  side,
  sideFirst = false,
  sideStays = false,
  children,
}: {
  head: ReactNode;
  side: ReactNode;
  sideFirst?: boolean;
  /** Stays on the screen while the rest is read. Only for a short one. */
  sideStays?: boolean;
  children: ReactNode;
}) {
  const main = (
    <div className={styles.columnsMain}>
      <Stack>{children}</Stack>
    </div>
  );
  return (
    <div className={styles.columns}>
      <div className={styles.columnsHead}>{head}</div>
      {sideFirst ? null : main}
      <div className={styles.columnsSide} data-stays={sideStays || undefined}>
        <Stack>{side}</Stack>
      </div>
      {sideFirst ? main : null}
    </div>
  );
}

/** Buttons next to each other; they wrap when there is no room. */
export function ActionRow({ children }: { children: ReactNode }) {
  return <div className={styles.actionRow}>{children}</div>;
}
