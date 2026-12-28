"use client";

import { Ship } from "lucide-react";
import { useState } from "react";
import { notify } from "../../lib/feedback";
import {
  memberApi,
  MemberApiError,
  refreshMemberData,
  useMemberData,
} from "../../lib/memberApi";
import { canonicalPosition } from "../../lib/yachtOperations";
import type { YachtWorkspaceCard } from "../../lib/yachtWorkspace";
import { useLanguage } from "../LanguageProvider";
import { PositionSelect } from "../PositionSelect";
import { Button, ButtonLink } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field, Fields, FormError } from "../ui/Form";
import { EmptyState, ErrorState, Loading } from "../ui/State";
import { invitationProblem } from "./invitationTexts";

const copy = {
  en: {
    title: (name: string) => `Add ${name} to a yacht`,
    text: "They receive an invitation in My Deck and are on board once they accept it.",
    yacht: "Yacht",
    choose: "Select",
    yachtMissing: "Choose a yacht.",
    position: "Position on this yacht",
    positionMissing: "Choose a position.",
    cancel: "Cancel",
    send: "Send invitation",
    sent: (name: string) => `Invitation sent to ${name}.`,
    noYachtTitle: "Add your yacht first",
    noYachtText:
      "Crew lists, checklists and documents belong to a yacht. Adding one takes a minute.",
    addYacht: "Go to My yachts",
  },
  tr: {
    title: (name: string) => `Yata ekle: ${name}`,
    text: "Güvertem sayfasında bir davet alır; kabul edince yatın ekibinde olur.",
    yacht: "Yat",
    choose: "Seçin",
    yachtMissing: "Bir yat seçin.",
    position: "Bu yattaki pozisyonu",
    positionMissing: "Bir pozisyon seçin.",
    cancel: "Vazgeç",
    send: "Davet gönder",
    sent: (name: string) => `Davet gönderildi: ${name}.`,
    noYachtTitle: "Önce yatınızı ekleyin",
    noYachtText:
      "Ekip, kontrol listeleri ve belgeler bir yata bağlıdır. Yat eklemek bir dakika sürer.",
    addYacht: "Yatlarım sayfasına git",
  },
};

/** Invites somebody whose profile is open to one of the member's yachts. */
export function InviteToYachtDialog({
  crewId,
  name,
  position: suggestedPosition,
  onClose,
}: {
  /** The public Crew ID, eight characters. */
  crewId: string;
  name: string;
  position: string;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{
    yachts: YachtWorkspaceCard[];
  }>("/api/yachts");
  const yachts = data?.yachts || [];
  const [chosen, setChosen] = useState("");
  const [position, setPosition] = useState(() =>
    canonicalPosition(suggestedPosition),
  );
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const yachtId = chosen || (yachts.length === 1 ? yachts[0].id : "");

  async function send() {
    setChecked(true);
    setProblem("");
    if (!yachtId || !position) return;
    setSending(true);
    try {
      await memberApi(`/api/yachts/${yachtId}/crew-invitations`, {
        method: "POST",
        body: { crewId, position },
      });
      refreshMemberData(`/api/yachts/${yachtId}/crew`);
      notify.success(c.sent(name));
      onClose();
    } catch (failure) {
      setProblem(
        invitationProblem(
          failure instanceof MemberApiError ? failure.code : "",
          language,
        ),
      );
      setSending(false);
    }
  }

  if (!yachts.length) {
    return (
      <Dialog title={c.title(name)} onClose={onClose}>
        {data ? (
          <EmptyState
            icon={Ship}
            title={c.noYachtTitle}
            action={
              <ButtonLink href="/yachts" tone="primary">
                {c.addYacht}
              </ButtonLink>
            }
          >
            {c.noYachtText}
          </EmptyState>
        ) : error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <Loading rows={2} />
        )}
      </Dialog>
    );
  }

  return (
    <Dialog
      key="form"
      title={c.title(name)}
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
          label={c.yacht}
          error={checked && !yachtId ? c.yachtMissing : undefined}
        >
          {(control) => (
            <select
              {...control}
              value={yachtId}
              disabled={sending}
              onChange={(event) => setChosen(event.target.value)}
            >
              <option value="" disabled>
                {c.choose}
              </option>
              {yachts.map((yacht) => (
                <option key={yacht.id} value={yacht.id}>
                  {yacht.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field
          label={c.position}
          error={checked && !position ? c.positionMissing : undefined}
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
