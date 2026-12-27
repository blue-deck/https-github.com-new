"use client";

import { useState } from "react";
import { notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import {
  memberApi,
  MemberApiError,
  memberApiMessage,
} from "../../lib/memberApi";
import {
  reportNoteLimit,
  reportReasons,
  type MemberSubject,
  type ReportReason,
} from "../../lib/memberSubjects";
import { reportReasonLabel } from "../../lib/reportLabels";
import { useLanguage } from "../LanguageProvider";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import {
  Field,
  FieldGroup,
  Fields,
  FormError,
  OptionList,
  Switch,
} from "../ui/Form";
import { refreshAfterBlocking } from "./useBlocking";

const copy = {
  en: {
    title: "Report",
    text: "Only the BlueDeck team reads this. Nobody is told who reported them.",
    messages:
      "Only the BlueDeck team reads this, together with the last 30 messages. Nobody is told who reported them.",
    reason: "What is wrong?",
    reasonMissing: "Choose what is wrong.",
    note: "What happened?",
    block: "Also block this person",
    blockText: "You no longer hear from or see each other.",
    blockJob: "Also block this employer",
    blockJobText:
      "You no longer see their job posts. Your applications to them are withdrawn.",
    send: "Send report",
    sent: "Thank you. We have received your report.",
  },
  tr: {
    title: "Şikâyet et",
    text: "Bunu yalnızca BlueDeck ekibi okur. Kimin şikâyet ettiği söylenmez.",
    messages:
      "Bunu yalnızca BlueDeck ekibi okur; son 30 mesaj da eklenir. Kimin şikâyet ettiği söylenmez.",
    reason: "Sorun nedir?",
    reasonMissing: "Sorunun ne olduğunu seçin.",
    note: "Ne oldu?",
    block: "Bu kişiyi de engelle",
    blockText: "Artık birbirinize ulaşamaz ve birbirinizi görmezsiniz.",
    blockJob: "İlan sahibini de engelle",
    blockJobText:
      "İlanlarını artık görmezsiniz. Ona yaptığınız başvurular geri çekilir.",
    send: "Şikâyeti gönder",
    sent: "Teşekkür ederiz. Şikâyetiniz bize ulaştı.",
  },
} as const;

/** Tells the administrator what is wrong with somebody or something. */
export function ReportDialog({
  subject,
  blocked,
  onClose,
  onBlocked,
}: {
  subject: MemberSubject;
  /** True when there is nothing left to block. */
  blocked: boolean;
  onClose: () => void;
  onBlocked?: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const job = subject.kind === "job";
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [block, setBlock] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");

  async function send() {
    if (!reason) {
      setProblem(c.reasonMissing);
      return;
    }
    setProblem("");
    setSending(true);
    try {
      await memberApi("/api/reports", {
        method: "POST",
        body: { ...subject, reason, note: note.trim(), block },
      });
      notify.success(c.sent);
      onClose();
      if (block) {
        refreshAfterBlocking();
        onBlocked?.();
      }
    } catch (error) {
      const message = translatePhrase(memberApiMessage(error), language);
      if (error instanceof MemberApiError && error.code === "not_blocked") {
        // The report itself has arrived; only the block is missing.
        notify.error(message);
        onClose();
        return;
      }
      setProblem(message);
      setSending(false);
    }
  }

  return (
    <Dialog
      title={c.title}
      description={subject.kind === "conversation" ? c.messages : c.text}
      busy={sending}
      onClose={onClose}
      onSubmit={() => void send()}
      footer={
        <Button type="submit" tone="primary" pending={sending}>
          {c.send}
        </Button>
      }
    >
      <Fields>
        <FieldGroup label={c.reason}>
          <OptionList
            label={c.reason}
            options={reportReasons.map((value) => ({
              value,
              label: reportReasonLabel(value, language),
            }))}
            value={reason}
            disabled={sending}
            onChange={(value) => {
              setReason(value);
              setProblem("");
            }}
          />
        </FieldGroup>
        <Field label={c.note} optional>
          {(control) => (
            <textarea
              {...control}
              rows={3}
              maxLength={reportNoteLimit}
              value={note}
              disabled={sending}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
        {blocked ? null : (
          <Switch
            label={job ? c.blockJob : c.block}
            hint={job ? c.blockJobText : c.blockText}
            checked={block}
            disabled={sending}
            onChange={setBlock}
          />
        )}
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
