"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { invitationProblem } from "../../../../components/invitations/invitationTexts";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button } from "../../../../components/ui/Button";
import { Dialog } from "../../../../components/ui/Dialog";
import { useCopy } from "../../../../components/ui/useCopy";
import { Fields, FormError } from "../../../../components/ui/Form";
import { formatDay } from "../../../../lib/dates";
import { notify } from "../../../../lib/feedback";
import { memberApi, MemberApiError } from "../../../../lib/memberApi";
import type { YachtInvitation } from "../../../../lib/yachtCrew";
import { positionLabel } from "../../../../lib/yachtLabels";

const copy = {
  en: {
    pending: (day: string) =>
      `The invitation waits in My Deck and can be accepted until ${day}. You can also share the link, for example on WhatsApp.`,
    expired:
      "Nobody answered in time. Send the invitation again to give another 14 days.",
    declined:
      "This person said no. If you agree on it together, you can send the invitation again later.",
    copyLink: "Copy link",
    copied: "Link copied",
    again: "Send again",
    againDone: "Invitation sent again.",
    cancel: "Cancel invitation",
    cancelled: "Invitation cancelled.",
  },
  tr: {
    pending: (day: string) =>
      `Davet Güvertem sayfasında bekliyor ve ${day} tarihine kadar kabul edilebilir. Bağlantıyı örneğin WhatsApp’tan da paylaşabilirsiniz.`,
    expired:
      "Süresi içinde yanıt gelmedi. 14 gün daha vermek için daveti yeniden gönderin.",
    declined:
      "Bu kişi daveti reddetti. Aranızda anlaşırsanız daha sonra yeniden gönderebilirsiniz.",
    copyLink: "Bağlantıyı kopyala",
    copied: "Bağlantı kopyalandı",
    again: "Yeniden gönder",
    againDone: "Davet yeniden gönderildi.",
    cancel: "Daveti iptal et",
    cancelled: "Davet iptal edildi.",
  },
} as const;

export function InvitationDialog({
  yachtId,
  invitation,
  onClose,
  onChanged,
}: {
  yachtId: string;
  invitation: YachtInvitation;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState<"again" | "cancel" | null>(null);
  const [problem, setProblem] = useState("");
  const { copied, copy: copyText } = useCopy();
  const waiting = invitation.status === "pending";

  async function answer(action: "again" | "cancel") {
    setProblem("");
    setBusy(action);
    try {
      await memberApi(
        `/api/yachts/${yachtId}/crew-invitations/${invitation.id}`,
        { method: action === "again" ? "POST" : "DELETE" },
      );
      onChanged();
      notify.success(action === "again" ? c.againDone : c.cancelled);
      onClose();
    } catch (error) {
      setProblem(
        invitationProblem(
          error instanceof MemberApiError ? error.code : "",
          language,
        ),
      );
      setBusy(null);
    }
  }

  return (
    <Dialog
      size="small"
      title={invitation.recipient}
      description={positionLabel(invitation.position, language)}
      busy={busy !== null}
      onClose={onClose}
      footer={
        waiting ? (
          <Button
            tone="danger"
            pending={busy === "cancel"}
            onClick={() => void answer("cancel")}
          >
            {c.cancel}
          </Button>
        ) : (
          <Button
            tone="primary"
            pending={busy === "again"}
            onClick={() => void answer("again")}
          >
            {c.again}
          </Button>
        )
      }
    >
      <Fields>
        <p>
          {waiting
            ? c.pending(formatDay(invitation.expiresAt, language))
            : c[invitation.status === "declined" ? "declined" : "expired"]}
        </p>
        {waiting && invitation.link ? (
          <Button
            wide
            icon={copied ? Check : Copy}
            onClick={() => void copyText(invitation.link || "")}
          >
            {copied ? c.copied : c.copyLink}
          </Button>
        ) : null}
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
