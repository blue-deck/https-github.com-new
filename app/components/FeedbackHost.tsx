"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  dismissNotice,
  getFeedbackState,
  getServerFeedbackState,
  settleConfirmation,
  subscribeFeedback,
  type Notice,
  type NoticeTone,
} from "../lib/feedback";
import { useSitePath } from "../lib/useSitePath";
import { ConfirmationDialog } from "./ConfirmationDialog";
import { useLanguage } from "./LanguageProvider";

const noticeLifetimeMilliseconds: Record<NoticeTone, number> = {
  success: 4_500,
  info: 6_000,
  error: 9_000,
};

const noticeIcons = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
} as const;

// Mounted once in the root layout.
export function FeedbackHost() {
  const { language } = useLanguage();
  const { notices, confirmation } = useSyncExternalStore(
    subscribeFeedback,
    getFeedbackState,
    getServerFeedbackState,
  );
  const pathname = useSitePath();
  const previousPathname = useRef(pathname);
  const noticesRef = useRef<HTMLDivElement>(null);
  const newestNotice = notices.at(-1)?.id;

  // An open window lies above the whole page. Opening the notices again puts
  // them above that window, so a message is never hidden behind it.
  useEffect(() => {
    const stack = noticesRef.current;
    if (!stack || typeof stack.showPopover !== "function") return;
    if (stack.matches(":popover-open")) stack.hidePopover();
    if (newestNotice !== undefined) stack.showPopover();
  }, [newestNotice]);

  // A question belongs to the page that asked it.
  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    settleConfirmation(false);
  }, [pathname]);

  return (
    <>
      <div
        ref={noticesRef}
        className="bd-notice-stack"
        popover="manual"
        aria-live="polite"
        aria-relevant="additions"
      >
        {notices.map((notice) => (
          <NoticeCard key={notice.id} notice={notice} />
        ))}
      </div>
      {confirmation ? (
        <ConfirmationDialog
          key={confirmation.id}
          title={confirmation.title}
          message={confirmation.message}
          confirmLabel={confirmation.confirmLabel}
          cancelLabel={
            confirmation.cancelLabel || (language === "tr" ? "Vazgeç" : "Cancel")
          }
          tone={confirmation.tone}
          onConfirm={() => settleConfirmation(true)}
          onCancel={() => settleConfirmation(false)}
        />
      ) : null}
    </>
  );
}

function NoticeCard({ notice }: { notice: Notice }) {
  const { language } = useLanguage();
  const Icon = noticeIcons[notice.tone];

  useEffect(() => {
    const timer = window.setTimeout(
      () => dismissNotice(notice.id),
      noticeLifetimeMilliseconds[notice.tone],
    );
    return () => window.clearTimeout(timer);
  }, [notice.id, notice.tone]);

  return (
    <div
      className="bd-notice"
      data-tone={notice.tone}
      role={notice.tone === "error" ? "alert" : "status"}
    >
      <Icon className="bd-notice-icon" aria-hidden />
      <p className="bd-notice-message">{notice.message}</p>
      <button
        type="button"
        className="bd-focus bd-notice-close"
        aria-label={language === "tr" ? "Bildirimi kapat" : "Dismiss message"}
        data-i18n-ignore
        onClick={() => dismissNotice(notice.id)}
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
