"use client";

import { Handshake } from "lucide-react";
import { useState } from "react";
import { notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import { memberApiMessage } from "../../lib/memberApi";
import { changeTeam } from "../../lib/team";
import type { TeamCoupleInvitation } from "../../lib/teamCouple";
import { positionLabel } from "../../lib/yachtLabels";
import { useLanguage } from "../LanguageProvider";
import { SafetyMenu } from "../safety/SafetyMenu";
import { Offer, type Answer } from "./Offer";

const copy = {
  en: {
    asks: "Would like to apply for jobs together with you.",
    accept: "Accept",
    decline: "Decline",
    accepted: (name: string) =>
      `You are linked with ${name}. You can now apply for jobs together.`,
    declined: "Request declined.",
  },
  tr: {
    asks: "İlanlara sizinle birlikte başvurmak istiyor.",
    accept: "Kabul et",
    decline: "Reddet",
    accepted: (name: string) =>
      `${name} ile bağlandınız. Artık ilanlara birlikte başvurabilirsiniz.`,
    declined: "İstek reddedildi.",
  },
} as const;

/** Somebody who would like to apply for jobs together, with both answers. */
export function TeamRequestOffer({
  request,
}: {
  request: TeamCoupleInvitation;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState<Answer | null>(null);
  const [problem, setProblem] = useState("");

  async function answer(choice: Answer) {
    setProblem("");
    setBusy(choice);
    try {
      await changeTeam(request, choice);
      notify.success(
        choice === "accept" ? c.accepted(request.fullName) : c.declined,
      );
    } catch (error) {
      setProblem(translatePhrase(memberApiMessage(error), language));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Offer
      icon={Handshake}
      title={request.fullName}
      text={c.asks}
      hint={[
        positionLabel(request.currentPosition, language),
        `Crew ID ${request.publicCrewId}`,
      ]
        .filter(Boolean)
        .join(" · ")}
      yes={c.accept}
      no={c.decline}
      busy={busy}
      problem={problem}
      onAnswer={(choice) => void answer(choice)}
      safety={
        <SafetyMenu
          subject={{ kind: "team", id: request.relationshipId }}
          title={request.fullName}
        />
      }
    />
  );
}
