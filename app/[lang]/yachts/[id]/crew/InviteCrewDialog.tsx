"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { invitationProblem } from "../../../../components/invitations/invitationTexts";
import { useLanguage } from "../../../../components/LanguageProvider";
import { PositionSelect } from "../../../../components/PositionSelect";
import { Button } from "../../../../components/ui/Button";
import { Dialog } from "../../../../components/ui/Dialog";
import { useCopy } from "../../../../components/ui/useCopy";
import { Field, Fields, FormError } from "../../../../components/ui/Form";
import { memberApi, MemberApiError } from "../../../../lib/memberApi";

const copy = {
  en: {
    title: "Invite crew",
    text: "Ask for the Crew ID, or use the e-mail address of the BlueDeck account.",
    recipient: "Crew ID or e-mail",
    recipientHint:
      "The Crew ID is at the top of every crew profile, for example 4C352B4B.",
    recipientMissing: "Enter a Crew ID or an e-mail address.",
    position: "Position on this yacht",
    positionMissing: "Choose a position.",
    cancel: "Cancel",
    send: "Send invitation",
    sentTitle: "Invitation sent",
    sentText: (recipient: string) =>
      `${recipient} finds the invitation in My Deck and can accept it for 14 days.`,
    sentByEmail: (recipient: string) =>
      `${recipient} hears of it by e-mail or on BlueDeck and can accept it for 14 days.`,
    share: "You can also share the link yourself, for example on WhatsApp.",
    shareToo:
      "BlueDeck does not send e-mails yet. Share the link as well: without a BlueDeck account this person hears nothing.",
    copyLink: "Copy link",
    copied: "Link copied",
    another: "Invite another",
    done: "Done",
  },
  tr: {
    title: "Mürettebat davet et",
    text: "Crew ID’sini isteyin ya da BlueDeck hesabının e-posta adresini yazın.",
    recipient: "Crew ID veya e-posta",
    recipientHint:
      "Crew ID her mürettebat profilinin üstünde yazar, örneğin 4C352B4B.",
    recipientMissing: "Bir Crew ID veya e-posta adresi yazın.",
    position: "Bu yattaki pozisyonu",
    positionMissing: "Bir pozisyon seçin.",
    cancel: "Vazgeç",
    send: "Davet gönder",
    sentTitle: "Davet gönderildi",
    sentText: (recipient: string) =>
      `${recipient} daveti Güvertem sayfasında görür ve 14 gün içinde kabul edebilir.`,
    sentByEmail: (recipient: string) =>
      `${recipient} daveti e-postayla ya da BlueDeck’te görür ve 14 gün içinde kabul edebilir.`,
    share: "Bağlantıyı örneğin WhatsApp’tan kendiniz de paylaşabilirsiniz.",
    shareToo:
      "BlueDeck henüz e-posta göndermiyor. Bağlantıyı siz de iletin; BlueDeck hesabı yoksa bu kişinin haberi olmaz.",
    copyLink: "Bağlantıyı kopyala",
    copied: "Bağlantı kopyalandı",
    another: "Başka birini davet et",
    done: "Tamam",
  },
} as const;

export function InviteCrewDialog({
  yachtId,
  onClose,
  onSent,
}: {
  yachtId: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [recipient, setRecipient] = useState("");
  const [position, setPosition] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const [missing, setMissing] = useState({ recipient: false, position: false });
  const [sent, setSent] = useState<{
    text: string;
    share: string;
    link: string;
  } | null>(null);
  const { copied, copy: copyText } = useCopy();

  async function send() {
    const value = recipient.trim();
    setMissing({ recipient: !value, position: !position });
    setProblem("");
    if (!value || !position) return;
    setSending(true);
    try {
      const byEmail = value.includes("@");
      const result = await memberApi<{
        invitation: { link: string };
        sendsEmails: boolean;
      }>(`/api/yachts/${yachtId}/crew-invitations`, {
        method: "POST",
        body: byEmail
          ? { email: value, position }
          : { crewId: value.toUpperCase(), position },
      });
      setSent({
        text: !byEmail
          ? c.sentText(value.toUpperCase())
          : result.sendsEmails
            ? c.sentByEmail(value)
            : c.sentText(value),
        share: byEmail && !result.sendsEmails ? c.shareToo : c.share,
        link: result.invitation.link,
      });
      onSent();
    } catch (error) {
      setProblem(
        invitationProblem(
          error instanceof MemberApiError ? error.code : "",
          language,
        ),
      );
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <Dialog
        key="sent"
        size="small"
        title={c.sentTitle}
        description={sent.text}
        onClose={onClose}
        footer={
          <>
            <Button
              tone="quiet"
              onClick={() => {
                setSent(null);
                setRecipient("");
              }}
            >
              {c.another}
            </Button>
            <Button tone="primary" onClick={onClose}>
              {c.done}
            </Button>
          </>
        }
      >
        <Fields>
          <p>{sent.share}</p>
          <Button
            wide
            icon={copied ? Check : Copy}
            onClick={() => void copyText(sent.link)}
          >
            {copied ? c.copied : c.copyLink}
          </Button>
        </Fields>
      </Dialog>
    );
  }

  return (
    <Dialog
      key="form"
      title={c.title}
      description={c.text}
      busy={sending}
      onClose={onClose}
      onSubmit={() => void send()}
      footer={
        <>
          <Button tone="quiet" onClick={onClose} disabled={sending}>
            {c.cancel}
          </Button>
          <Button type="submit" tone="primary" pending={sending}>
            {c.send}
          </Button>
        </>
      }
    >
      <Fields>
        <Field
          label={c.recipient}
          hint={c.recipientHint}
          error={missing.recipient ? c.recipientMissing : ""}
        >
          {(control) => (
            <input
              {...control}
              data-autofocus
              value={recipient}
              disabled={sending}
              maxLength={254}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) => setRecipient(event.target.value)}
            />
          )}
        </Field>
        <Field
          label={c.position}
          error={missing.position ? c.positionMissing : ""}
        >
          {(control) => (
            <PositionSelect
              control={control}
              value={position}
              disabled={sending}
              onChange={setPosition}
            />
          )}
        </Field>
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
