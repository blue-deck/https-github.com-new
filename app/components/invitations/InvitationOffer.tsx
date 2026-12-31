"use client";

import { Ship } from "lucide-react";
import { useState } from "react";
import { accountAddress } from "../../lib/accountAccess";
import { overviewAddress } from "../../lib/accountOverview";
import type { CrewInvitation } from "../../lib/crewWorkspace";
import { formatDay } from "../../lib/dates";
import { confirmAction, notify } from "../../lib/feedback";
import type { Language } from "../../lib/languages";
import {
  memberApi,
  MemberApiError,
  refreshMemberData,
} from "../../lib/memberApi";
import { positionLabel } from "../../lib/yachtLabels";
import { useLanguage } from "../LanguageProvider";
import { MessageButton } from "../safety/MessageButton";
import { SafetyMenu } from "../safety/SafetyMenu";
import { ActionRow } from "../ui/Page";
import { Offer, type Answer } from "./Offer";

const copy = {
  en: {
    asks: (captain: string, position: string) =>
      `${captain || "The captain"} invites you to join the crew${
        position ? ` as ${position}` : ""
      }.`,
    until: (day: string) =>
      `You can answer until ${day}. Once you join, the captain sees your contact details and certificates, and everybody on board your name and position.`,
    join: "Join the yacht",
    decline: "Decline",
    ask: "Ask the captain",
    joined: (yacht: string) => `Welcome aboard! You now belong to ${yacht}.`,
    declineTitle: "Decline this invitation?",
    declineText:
      "The captain sees that you declined and can only invite you again after 7 days.",
    keep: "Not now",
    declined: "Invitation declined.",
  },
  tr: {
    asks: (captain: string, position: string) =>
      `${captain || "Kaptan"} sizi ekibe katılmaya davet ediyor.${
        position ? ` Göreviniz: ${position}.` : ""
      }`,
    until: (day: string) =>
      `${day} tarihine kadar yanıtlayabilirsiniz. Katıldığınızda kaptan iletişim ve belge bilgilerinizi, yattaki herkes adınızı ve görevinizi görür.`,
    join: "Yata katıl",
    decline: "Reddet",
    ask: "Kaptana sor",
    joined: (yacht: string) => `Hoş geldiniz! Artık ${yacht} ekibindesiniz.`,
    declineTitle: "Bu davet reddedilsin mi?",
    declineText:
      "Kaptan reddettiğinizi görür ve sizi ancak 7 gün sonra yeniden davet edebilir.",
    keep: "Şimdi değil",
    declined: "Davet reddedildi.",
  },
} as const;

const problems: Record<string, Record<Language, string>> = {
  closed: {
    en: "This invitation is no longer active. Ask the captain for a new one.",
    tr: "Bu davet artık geçerli değil. Kaptandan yeni bir davet isteyin.",
  },
  captain_inactive: {
    en: "The captain can no longer add crew to this yacht.",
    tr: "Kaptan artık bu yata ekip ekleyemiyor.",
  },
  already_claimed: {
    en: "This invitation is already connected to another crew profile.",
    tr: "Bu davet zaten başka bir mürettebat profiline bağlı.",
  },
  email_not_verified: {
    en: "Confirm your email address first. The link is in the email from BlueDeck.",
    tr: "Önce e-posta adresinizi doğrulayın. Bağlantı BlueDeck’in gönderdiği e-postada.",
  },
  offline: {
    en: "BlueDeck could not be reached. Check your connection and try again.",
    tr: "BlueDeck’e ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.",
  },
};
problems.not_found = problems.closed;

export function answerProblem(code: string, language: Language) {
  return (
    problems[code]?.[language] ||
    (language === "tr"
      ? "Yanıtınız kaydedilemedi. Lütfen tekrar deneyin."
      : "Your answer could not be saved. Please try again.")
  );
}

/** An invitation to a yacht with both answers. */
export function InvitationOffer({
  invitation,
  level = 2,
  onJoined,
}: {
  invitation: CrewInvitation;
  level?: 1 | 2;
  onJoined?: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState<Answer | null>(null);
  const [problem, setProblem] = useState("");
  const position = positionLabel(invitation.position, language);
  const subject = { kind: "invitation", id: invitation.token } as const;

  async function answer(choice: Answer) {
    if (
      choice === "decline" &&
      !(await confirmAction({
        title: c.declineTitle,
        message: c.declineText,
        confirmLabel: c.decline,
        cancelLabel: c.keep,
      }))
    ) {
      return;
    }
    setProblem("");
    setBusy(choice);
    try {
      await memberApi(
        `/api/crew-invitations/${encodeURIComponent(invitation.token)}`,
        { method: "POST", body: { answer: choice } },
      );
      notify.success(
        choice === "accept" ? c.joined(invitation.yachtName) : c.declined,
      );
      if (choice === "accept") onJoined?.();
      refreshMemberData(
        "/api/crew",
        "/api/yachts",
        overviewAddress,
        accountAddress,
      );
    } catch (error) {
      setProblem(
        answerProblem(
          error instanceof MemberApiError ? error.code : "",
          language,
        ),
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <Offer
      icon={Ship}
      level={level}
      title={invitation.yachtName}
      text={c.asks(invitation.captainName, position)}
      hint={c.until(formatDay(invitation.expiresAt, language))}
      yes={c.join}
      no={c.decline}
      busy={busy}
      problem={problem}
      onAnswer={(choice) => void answer(choice)}
      safety={
        <SafetyMenu
          subject={subject}
          title={invitation.captainName || invitation.yachtName}
        />
      }
    >
      <ActionRow>
        <MessageButton subject={subject} look="text">
          {c.ask}
        </MessageButton>
      </ActionRow>
    </Offer>
  );
}
