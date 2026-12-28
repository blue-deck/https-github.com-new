"use client";

import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { failureText } from "../../lib/failureText";
import { confirmAction, notify } from "../../lib/feedback";
import { memberApi, refreshMemberData } from "../../lib/memberApi";

const copy = {
  en: {
    title: "Withdraw your application?",
    text: "The employer will no longer see your application. You can apply again while the job post is online.",
    confirm: "Withdraw",
    cancel: "Cancel",
    done: "Application withdrawn.",
  },
  tr: {
    title: "Başvurunuz geri çekilsin mi?",
    text: "İşveren başvurunuzu artık göremez. İlan yayındayken yeniden başvurabilirsiniz.",
    confirm: "Geri çek",
    cancel: "Vazgeç",
    done: "Başvurunuz geri çekildi.",
  },
};

/** Asks first, then takes an application back. */
export function useWithdrawApplication() {
  const { language } = useLanguage();
  const c = copy[language];
  const [withdrawing, setWithdrawing] = useState(false);

  async function withdraw(application: { jobPostId: string; version: number }) {
    const confirmed = await confirmAction({
      title: c.title,
      message: c.text,
      confirmLabel: c.confirm,
      cancelLabel: c.cancel,
      tone: "danger",
    });
    if (!confirmed) return false;
    setWithdrawing(true);
    try {
      await memberApi(`/api/jobs/${application.jobPostId}/application`, {
        method: "PATCH",
        body: { action: "withdraw", version: application.version },
      });
      notify.success(c.done);
      return true;
    } catch (error) {
      notify.error(failureText(error, language));
      return false;
    } finally {
      setWithdrawing(false);
      refreshMemberData(
        "/api/applications",
        `/api/jobs/${application.jobPostId}/application`,
      );
    }
  }

  return { withdraw, withdrawing };
}
