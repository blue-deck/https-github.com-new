"use client";

import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Form";
import { notify } from "../../../lib/feedback";
import { translatePhrase } from "../../../lib/i18n";
import { memberApiMessage } from "../../../lib/memberApi";
import { askForTeam } from "../../../lib/team";
import { maximumTeamCoupleCrewIdLength } from "../../../lib/teamCouple";

const copy = {
  en: {
    title: "Add a person",
    text: "They see your name and position. You are linked once they accept.",
    crewId: "Crew ID",
    hint: "Everybody finds their own Crew ID on their dashboard, for example 4C352B4B.",
    missing: "Enter a Crew ID.",
    cancel: "Cancel",
    send: "Send request",
    sent: "Request sent.",
  },
  tr: {
    title: "Kişi ekle",
    text: "Karşı taraf adınızı ve pozisyonunuzu görür. Kabul ettiğinde bağlanırsınız.",
    crewId: "Crew ID",
    hint: "Herkes kendi Crew ID’sini panelinde görür, örneğin 4C352B4B.",
    missing: "Bir Crew ID yazın.",
    cancel: "Vazgeç",
    send: "İstek gönder",
    sent: "İstek gönderildi.",
  },
} as const;

/** Asks somebody, known by their Crew ID, to apply for jobs together. */
export function AddPersonDialog({ onClose }: { onClose: () => void }) {
  const { language } = useLanguage();
  const c = copy[language];
  const [crewId, setCrewId] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");

  async function send() {
    const value = crewId.trim();
    setProblem(value ? "" : c.missing);
    if (!value) return;
    setSending(true);
    try {
      await askForTeam(value);
      notify.success(c.sent);
      onClose();
    } catch (error) {
      setProblem(translatePhrase(memberApiMessage(error), language));
      setSending(false);
    }
  }

  return (
    <Dialog
      size="small"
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
      <Field label={c.crewId} hint={c.hint} error={problem}>
        {(control) => (
          <input
            {...control}
            data-autofocus
            value={crewId}
            disabled={sending}
            maxLength={maximumTeamCoupleCrewIdLength}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(event) => setCrewId(event.target.value)}
          />
        )}
      </Field>
    </Dialog>
  );
}
