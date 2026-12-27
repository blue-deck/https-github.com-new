"use client";

import { Ship } from "lucide-react";
import { useState } from "react";
import type { CrewInvitation } from "../../lib/crewWorkspace";
import { formatDay } from "../../lib/dates";
import { confirmAction, notify } from "../../lib/feedback";
import type { Language } from "../../lib/i18n";
import {
  memberApi,
  MemberApiError,
  refreshMemberData,
} from "../../lib/memberApi";
import { positionLabel } from "../../lib/yachtLabels";
import { useLanguage } from "../LanguageProvider";
import { MessageButton } from "../safety/MessageButton";
import { SafetyMenu } from "../safety/SafetyMenu";
import { Button } from "../ui/Button";
import { FormError } from "../ui/Form";
import { ActionRow } from "../ui/Page";
import styles from "./invitations.module.css";

const copy = {
  en: {
    asks: (captain: string, position: string) =>
      `${captain || "The captain"} invites you to join the crew${
        position ? ` as ${position}` : ""
      }.`,
    until: (day: string) => `You can answer until ${day}.`,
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
    until: (day: string) => `${day} tarihine kadar yanıtlayabilirsiniz.`,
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
    en: "Confirm your e-mail address first. The link is in the e-mail from BlueDeck.",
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
  const Heading = level === 1 ? "h1" : "h2";
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [problem, setProblem] = useState("");
  const position = positionLabel(invitation.position, language);
  const subject = { kind: "invitation", id: invitation.token } as const;

  async function answer(choice: "accept" | "decline") {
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
      refreshMemberData("/api/crew");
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
    <section className={styles.offer}>
      <span className={styles.icon} aria-hidden>
        <Ship size={24} strokeWidth={1.7} />
      </span>
      <div className={styles.text}>
        <Heading>{invitation.yachtName}</Heading>
        <p>{c.asks(invitation.captainName, position)}</p>
        <p className={styles.until}>
          {c.until(formatDay(invitation.expiresAt, language))}
        </p>
        <FormError message={problem} />
        <div className={styles.answers}>
          <Button
            tone="primary"
            pending={busy === "accept"}
            disabled={busy !== null}
            onClick={() => void answer("accept")}
          >
            {c.join}
          </Button>
          <Button
            tone="quiet"
            pending={busy === "decline"}
            disabled={busy !== null}
            onClick={() => void answer("decline")}
          >
            {c.decline}
          </Button>
        </div>
        <ActionRow>
          <MessageButton subject={subject} look="text">
            {c.ask}
          </MessageButton>
        </ActionRow>
      </div>
      <div className={styles.more}>
        <SafetyMenu
          subject={subject}
          title={invitation.captainName || invitation.yachtName}
        />
      </div>
    </section>
  );
}
