"use client";

import { X } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { confirmAction } from "../../lib/feedback";
import { leaveQuestion } from "../../lib/leaveQuestion";
import { holdPageScroll } from "../../lib/pageScroll";
import { useLanguage } from "../LanguageProvider";
import { IconButton } from "./Button";
import styles from "./ui.module.css";

/**
 * A window above the page; on a phone it comes up from the bottom, and a menu
 * comes from the side. Render it while it is needed. With `onSubmit` its
 * content becomes a form, so the Enter key works.
 */
export function Dialog({
  title,
  description,
  lead,
  children,
  footer,
  size = "normal",
  placement = "center",
  role,
  busy = false,
  unsaved = false,
  translated = true,
  onClose,
  onSubmit,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** A picture beside the title. */
  lead?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** "photos" fills the whole screen; see PhotoViewer. */
  size?: "normal" | "small" | "photos";
  placement?: "center" | "side";
  role?: "alertdialog";
  /** While something is being saved the window stays open. */
  busy?: boolean;
  /** Something was entered that would be lost: whoever leaves is asked first.
      A button in the footer that gives it up closes the window at once. */
  unsaved?: boolean;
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
    const letPageScroll = holdPageScroll();
    return () => {
      dialog.close();
      letPageScroll();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  // Fields are switched off while something is being saved, and the focus is
  // gone with them. Afterwards everybody goes on where they were.
  const workedOnRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (busy) {
      workedOnRef.current = document.activeElement as HTMLElement | null;
      return;
    }
    const place = workedOnRef.current;
    workedOnRef.current = null;
    if (!place?.isConnected) return;
    const { activeElement, body } = document;
    if (activeElement === body || activeElement === dialogRef.current) {
      place.focus();
    }
  }, [busy]);

  const askingRef = useRef(false);
  async function leave() {
    if (busy || askingRef.current) return;
    if (unsaved) {
      askingRef.current = true;
      const given = await confirmAction(leaveQuestion[language]);
      askingRef.current = false;
      if (!given) return;
    }
    onClose();
  }

  useEffect(() => {
    if (!unsaved) return;
    // Whoever reloads or closes the page is asked by the browser.
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [unsaved]);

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
      data-placement={placement}
      data-i18n-ignore={translated || undefined}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-text` : undefined}
      aria-busy={busy || undefined}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        void leave();
      }}
      onClose={(event) => {
        // Pressing Esc again closes a window without asking first.
        const dialog = event.currentTarget;
        if (event.target !== dialog || dialog.open || !dialog.isConnected) {
          return;
        }
        if (busy || unsaved) dialog.showModal();
        void leave();
      }}
      onKeyDown={(event) => {
        // This window can stand inside the form of another one. The Enter key
        // in one of its fields must not send that form.
        const { currentTarget: dialog, target } = event;
        const form = target instanceof HTMLInputElement && target.form;
        if (event.key === "Enter" && form && !dialog.contains(form)) {
          event.preventDefault();
        }
      }}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const area = event.currentTarget.getBoundingClientRect();
        const outside =
          event.clientX < area.left ||
          event.clientX > area.right ||
          event.clientY < area.top ||
          event.clientY > area.bottom;
        if (outside) void leave();
      }}
    >
      <div className={styles.dialogHeader}>
        {lead}
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          {description ? <p id={`${id}-text`}>{description}</p> : null}
        </div>
        <IconButton
          icon={X}
          label={language === "tr" ? "Kapat" : "Close"}
          disabled={busy}
          onClick={() => void leave()}
        />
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
