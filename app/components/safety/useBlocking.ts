"use client";

import { useState } from "react";
import {
  refreshAccountAccess,
  useAccountAccess,
} from "../../lib/accountAccess";
import { failureText } from "../../lib/failureText";
import { confirmAction, notify } from "../../lib/feedback";
import {
  memberApi,
  refreshMemberData,
  useMemberData,
} from "../../lib/memberApi";
import type { MemberSubject } from "../../lib/memberSubjects";
import { useLanguage } from "../LanguageProvider";

const copy = {
  en: {
    title: "Block this person?",
    message:
      "You can no longer write to or invite each other, and invitations between you end. They are not told. You can remove the block in Settings.",
    done: "This person is blocked.",
    block: "Block",
    cancel: "Cancel",
    unblocked: "The block is removed.",
  },
  tr: {
    title: "Bu kişi engellensin mi?",
    message:
      "Birbirinize yazamaz ve davet gönderemezsiniz; aranızdaki davetler sona erer. Kendisine haber verilmez. Engeli Ayarlar’dan kaldırabilirsiniz.",
    done: "Bu kişi engellendi.",
    block: "Engelle",
    cancel: "Vazgeç",
    unblocked: "Engel kaldırıldı.",
  },
} as const;

/** A block can change every list, invitation and conversation. */
export function refreshAfterBlocking() {
  refreshMemberData("/api/");
  void refreshAccountAccess();
}

/** The own block on somebody; empty when there is none. */
export function useOwnBlock({ kind, id }: MemberSubject) {
  const { capabilities } = useAccountAccess();
  const question = new URLSearchParams({ kind, id });
  const { data } = useMemberData<{ blockId: string | null }>(
    capabilities?.blocksPeople ? `/api/blocks?${question}` : null,
  );
  return data?.blockId || "";
}

/** Both ways resolve true once they are done. */
export function useBlocking() {
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState(false);

  async function change(request: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await request();
      notify.success(done);
      refreshAfterBlocking();
      return true;
    } catch (error) {
      notify.error(failureText(error, language));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function block(subject: MemberSubject) {
    const confirmed = await confirmAction({
      title: c.title,
      message: c.message,
      confirmLabel: c.block,
      cancelLabel: c.cancel,
    });
    return (
      confirmed &&
      change(
        () => memberApi("/api/blocks", { method: "POST", body: subject }),
        c.done,
      )
    );
  }

  function unblock(blockId: string) {
    return change(
      () => memberApi(`/api/blocks/${blockId}`, { method: "DELETE" }),
      c.unblocked,
    );
  }

  return { busy, block, unblock };
}
