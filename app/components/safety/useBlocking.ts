"use client";

import { useState } from "react";
import {
  refreshAccountAccess,
  useAccountAccess,
} from "../../lib/accountAccess";
import { confirmAction, notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import {
  memberApi,
  memberApiMessage,
  refreshMemberData,
  useMemberData,
} from "../../lib/memberApi";
import type { MemberSubject } from "../../lib/memberSubjects";
import { forgetLists } from "../../lib/searchList";
import { useLanguage } from "../LanguageProvider";

const copy = {
  en: {
    person: {
      title: "Block this person?",
      message:
        "You can no longer write to or invite each other, and you no longer meet each other in the lists. Applications, invitations and a couple or team link between you end. They are not told. You can remove the block in Settings.",
      done: "This person is blocked.",
    },
    job: {
      title: "Block this employer?",
      message:
        "You no longer see their job posts. Your applications to them are withdrawn, also those you sent together with somebody else. If they wrote to you about this job, you can no longer write to each other either. They are not told that you blocked them. You can remove the block in Settings.",
      done: "This employer is blocked.",
    },
    block: "Block",
    cancel: "Cancel",
    unblocked: "The block is removed.",
  },
  tr: {
    person: {
      title: "Bu kişi engellensin mi?",
      message:
        "Birbirinize yazamaz, davet gönderemez ve listelerde birbirinizi görmezsiniz. Aranızdaki başvurular, davetler ve çift veya ekip bağlantısı sona erer. Kendisine haber verilmez. Engeli Ayarlar’dan kaldırabilirsiniz.",
      done: "Bu kişi engellendi.",
    },
    job: {
      title: "İlan sahibi engellensin mi?",
      message:
        "İlanlarını artık görmezsiniz. Ona yaptığınız başvurular, başkasıyla birlikte yaptıklarınız da dâhil, geri çekilir. Bu ilan için size yazdıysa artık yazışamazsınız. Engellediğiniz kendisine bildirilmez. Engeli Ayarlar’dan kaldırabilirsiniz.",
      done: "İlan sahibi engellendi.",
    },
    block: "Engelle",
    cancel: "Vazgeç",
    unblocked: "Engel kaldırıldı.",
  },
} as const;

/** A block can change every list, invitation, application and conversation. */
export function refreshAfterBlocking() {
  forgetLists();
  refreshMemberData("/api/");
  void refreshAccountAccess();
}

/** The own block on somebody; empty when there is none. */
export function useOwnBlock({ kind, id, memberId }: MemberSubject) {
  const { capabilities } = useAccountAccess();
  const question = new URLSearchParams({ kind, id });
  if (memberId) question.set("memberId", memberId);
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
      notify.error(translatePhrase(memberApiMessage(error), language));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function block(subject: MemberSubject) {
    const text = subject.kind === "job" ? c.job : c.person;
    const confirmed = await confirmAction({
      title: text.title,
      message: text.message,
      confirmLabel: c.block,
      cancelLabel: c.cancel,
    });
    return (
      confirmed &&
      change(
        () => memberApi("/api/blocks", { method: "POST", body: subject }),
        text.done,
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
