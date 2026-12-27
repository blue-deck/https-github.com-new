import { LoaderCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import styles from "./ui.module.css";

export type ButtonTone =
  "primary" | "secondary" | "quiet" | "danger" | "danger-solid";

type Look = {
  tone?: ButtonTone;
  size?: "normal" | "small";
  wide?: boolean;
  icon?: LucideIcon;
  children: ReactNode;
};

export function Button({
  tone = "secondary",
  size = "normal",
  wide,
  icon: Icon,
  pending = false,
  disabled,
  children,
  ...props
}: Look & Omit<ComponentProps<"button">, "className"> & { pending?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={styles.button}
      data-tone={tone}
      data-size={size}
      data-wide={wide}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
    >
      {pending ? (
        <LoaderCircle className={styles.spinner} aria-hidden />
      ) : Icon ? (
        <Icon aria-hidden />
      ) : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  tone = "secondary",
  size = "normal",
  wide,
  icon: Icon,
  children,
  ...props
}: Look & Omit<ComponentProps<typeof Link>, "className">) {
  return (
    <Link
      {...props}
      className={styles.button}
      data-tone={tone}
      data-size={size}
      data-wide={wide}
    >
      {Icon ? <Icon aria-hidden /> : null}
      {children}
    </Link>
  );
}

/** Opens a file or another website in a new tab. */
export function ExternalButton({
  tone = "secondary",
  size = "normal",
  wide,
  icon: Icon,
  children,
  ...props
}: Look & Omit<ComponentProps<"a">, "className">) {
  return (
    <a
      target="_blank"
      rel="noreferrer"
      {...props}
      className={styles.button}
      data-tone={tone}
      data-size={size}
      data-wide={wide}
    >
      {Icon ? <Icon aria-hidden /> : null}
      {children}
    </a>
  );
}

/** A button that shows only a picture; `label` is what it is called. */
export function IconButton({
  icon: Icon,
  label,
  outlined,
  ...props
}: {
  icon: LucideIcon;
  label: string;
  outlined?: boolean;
} & Omit<ComponentProps<"button">, "className" | "children">) {
  return (
    <button
      type="button"
      {...props}
      className={styles.iconButton}
      data-outlined={outlined}
      aria-label={label}
      title={label}
    >
      <Icon aria-hidden />
    </button>
  );
}

/** The same picture as a way to another page. */
export function IconLink({
  icon: Icon,
  label,
  outlined,
  ...props
}: {
  icon: LucideIcon;
  label: string;
  outlined?: boolean;
} & Omit<ComponentProps<typeof Link>, "className" | "children">) {
  return (
    <Link
      {...props}
      className={styles.iconButton}
      data-outlined={outlined}
      aria-label={label}
      title={label}
    >
      <Icon aria-hidden />
    </Link>
  );
}

/** A small action inside a text or a row. */
export function TextButton({
  icon: Icon,
  tone,
  children,
  ...props
}: {
  icon?: LucideIcon;
  tone?: "danger" | "quiet";
  children: ReactNode;
} & Omit<ComponentProps<"button">, "className">) {
  return (
    <button
      type="button"
      {...props}
      className={styles.textButton}
      data-tone={tone}
    >
      {Icon ? <Icon aria-hidden /> : null}
      {children}
    </button>
  );
}
