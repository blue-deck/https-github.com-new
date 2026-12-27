"use client";

import { X } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { useLanguage } from "../LanguageProvider";
import styles from "./ui.module.css";

let openDialogs = 0;
let bodyOverflow = "";

/**
 * A window above the page; on a phone it comes up from the bottom. Render it
 * while it is needed. With `onSubmit` its content becomes a form, so the Enter
 * key works.
 */
export function Dialog({
  title,
  description,
  children,
  footer,
  size = "normal",
  role,
  busy = false,
  translated = true,
  onClose,
  onSubmit,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "normal" | "small";
  role?: "alertdialog";
  /** While something is being saved the window stays open. */
  busy?: boolean;
  /** False when the texts still go through the shared phrase dictionary. */
  translated?: boolean;
  onClose: () => void;
  onSubmit?: () => void;
}) {
  const { language } = useLanguage();
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Some browsers do not return the focus when the window is removed.
    const opener = document.activeElement;
    dialog.showModal();
    // The first field when typing comes first, otherwise the window itself:
    // nobody should close or confirm something with a stray key press.
    (dialog.querySelector<HTMLElement>("[data-autofocus]") || dialog).focus();
    if (openDialogs === 0) {
      bodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    openDialogs += 1;
    return () => {
      dialog.close();
      openDialogs -= 1;
      if (openDialogs === 0) document.body.style.overflow = bodyOverflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  const content = (
    <>
      {children ? <div className={styles.dialogBody}>{children}</div> : null}
      {footer ? <div className={styles.dialogFooter}>{footer}</div> : null}
    </>
  );

  return (
    <dialog
      ref={dialogRef}
      role={role}
      tabIndex={-1}
      className={styles.dialog}
      data-size={size}
      data-i18n-ignore={translated || undefined}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-text` : undefined}
      aria-busy={busy || undefined}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClose={(event) => {
        // Pressing Esc again closes a window without asking first.
        const dialog = event.currentTarget;
        if (event.target !== dialog || dialog.open || !dialog.isConnected) {
          return;
        }
        if (busy) dialog.showModal();
        else onClose();
      }}
      onMouseDown={(event) => {
        if (busy || event.target !== event.currentTarget) return;
        const area = event.currentTarget.getBoundingClientRect();
        const outside =
          event.clientX < area.left ||
          event.clientX > area.right ||
          event.clientY < area.top ||
          event.clientY > area.bottom;
        if (outside) onClose();
      }}
    >
      <div className={styles.dialogHeader}>
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          {description ? <p id={`${id}-text`}>{description}</p> : null}
        </div>
        <button
          type="button"
          className={styles.close}
          onClick={onClose}
          disabled={busy}
          aria-label={language === "tr" ? "Kapat" : "Close"}
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      {onSubmit ? (
        <form
          className={styles.dialogForm}
          noValidate
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            if (!busy) onSubmit();
          }}
        >
          {content}
        </form>
      ) : (
        content
      )}
    </dialog>
  );
}
