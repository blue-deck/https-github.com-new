"use client";

import { CircleCheckBig, MailQuestion, UserRoundX } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import {
  answerProblem,
  InvitationOffer,
} from "../../components/invitations/InvitationOffer";
import { useLanguage } from "../../components/LanguageProvider";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Page, Stack } from "../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../components/ui/State";
import { useMemberData } from "../../lib/memberApi";
import { endWebBrowserSession } from "../../lib/webBrowserSession";
import { positionLabel } from "../../lib/yachtLabels";

const copy = {
  en: {
    closedTitle: "This invitation is no longer active",
    toBlueDeck: "Go to BlueDeck",
    signInTitle: "You are invited to join a yacht",
    signInText: (position: string, recipient: string) =>
      `Position: ${position}. Sign in with the account of ${recipient} to see the yacht and to answer.`,
    signIn: "Sign in",
    signUp: "Create an account",
    otherTitle: "This invitation belongs to another account",
    otherText: (recipient: string) =>
      `It was sent to ${recipient}. Sign in with that account to answer.`,
    otherAccount: "Use another account",
    acceptedTitle: "This invitation was accepted",
    acceptedText: "You will find the yacht and your checklists in My Deck.",
    openMyDeck: "Open My Deck",
  },
  tr: {
    closedTitle: "Bu davet artık geçerli değil",
    toBlueDeck: "BlueDeck’e git",
    signInTitle: "Bir yata davet edildiniz",
    signInText: (position: string, recipient: string) =>
      `Görev: ${position}. Yatı görmek ve yanıtlamak için ${recipient} hesabıyla giriş yapın.`,
    signIn: "Giriş yap",
    signUp: "Hesap oluştur",
    otherTitle: "Bu davet başka bir hesaba ait",
    otherText: (recipient: string) =>
      `Davet ${recipient} için gönderildi. Yanıtlamak için o hesapla giriş yapın.`,
    otherAccount: "Başka hesap kullan",
    acceptedTitle: "Bu davet kabul edildi",
    acceptedText: "Yatı ve kontrol listelerinizi My Deck sayfasında bulursunuz.",
    openMyDeck: "My Deck’i aç",
  },
} as const;

type Invitation = {
  position: string;
  department: string;
  recipientLabel: string;
  status: "pending" | "accepted";
  /** Null without a session. */
  yours: boolean | null;
  yachtName?: string | null;
  captainName?: string | null;
  expiresAt?: string;
};

export default function InvitationPage() {
  const token = String(useParams()?.token || "");
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{ invitation: Invitation }>(
    `/api/crew-invitations/${encodeURIComponent(token)}`,
  );

  if (error?.status === 404 || error?.status === 410) {
    return (
      <Page width="narrow">
        <EmptyState
          icon={MailQuestion}
          level={1}
          title={c.closedTitle}
          action={<ButtonLink href="/dashboard">{c.toBlueDeck}</ButtonLink>}
        >
          {answerProblem("closed", language)}
        </EmptyState>
      </Page>
    );
  }
  if (!data) {
    return (
      <Page width="narrow" busy={!error}>
        {error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <Loading rows={2} />
        )}
      </Page>
    );
  }

  const { invitation } = data;
  const signIn = `/login?next=${encodeURIComponent(`/invitations/${token}`)}`;
  if (invitation.yours === false) {
    return (
      <Page width="narrow">
        <EmptyState
          icon={UserRoundX}
          level={1}
          title={c.otherTitle}
          action={<SwitchAccount href={signIn} label={c.otherAccount} />}
        >
          {c.otherText(invitation.recipientLabel)}
        </EmptyState>
      </Page>
    );
  }
  if (invitation.status === "accepted") {
    return (
      <Page width="narrow">
        <EmptyState
          icon={CircleCheckBig}
          level={1}
          title={c.acceptedTitle}
          action={
            <ButtonLink tone="primary" href="/crew/tasks">
              {c.openMyDeck}
            </ButtonLink>
          }
        >
          {c.acceptedText}
        </EmptyState>
      </Page>
    );
  }
  if (!invitation.yours) {
    return (
      <Page width="narrow">
        <EmptyState
          icon={MailQuestion}
          level={1}
          title={c.signInTitle}
          action={
            <>
              <ButtonLink tone="primary" href={signIn}>
                {c.signIn}
              </ButtonLink>
              <ButtonLink href={`${signIn}&mode=signup&role=crew`}>
                {c.signUp}
              </ButtonLink>
            </>
          }
        >
          {c.signInText(
            positionLabel(invitation.position, language),
            invitation.recipientLabel,
          )}
        </EmptyState>
      </Page>
    );
  }
  return (
    <Page width="narrow">
      <Stack>
        <InvitationOffer
          level={1}
          invitation={{
            token,
            position: invitation.position,
            department: invitation.department,
            yachtName: invitation.yachtName || "",
            captainName: invitation.captainName || "",
            expiresAt: invitation.expiresAt || "",
          }}
          onJoined={() => router.replace("/crew/tasks")}
        />
      </Stack>
    </Page>
  );
}

/** Signs out first: the sign-in page otherwise keeps the open account. */
function SwitchAccount({ href, label }: { href: string; label: string }) {
  async function change() {
    if (await endWebBrowserSession("manual")) window.location.replace(href);
    else window.location.reload();
  }
  return (
    <Button tone="primary" onClick={() => void change()}>
      {label}
    </Button>
  );
}
