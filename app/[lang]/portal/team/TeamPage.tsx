"use client";

import {
  Check,
  Copy,
  Handshake,
  Hourglass,
  IdCard,
  Unlink,
  UserPlus,
} from "lucide-react";
import { useState } from "react";
import { TeamRequestOffer } from "../../../components/invitations/TeamRequestOffer";
import { useLanguage } from "../../../components/LanguageProvider";
import { SafetyMenu } from "../../../components/safety/SafetyMenu";
import { Button, ButtonLink, TextButton } from "../../../components/ui/Button";
import {
  Card,
  CardFooter,
  CardHint,
  initialsOf,
  Pill,
  Row,
  Rows,
} from "../../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { useCopy } from "../../../components/ui/useCopy";
import { formatMoment } from "../../../lib/dates";
import { confirmAction, notify } from "../../../lib/feedback";
import { translatePhrase } from "../../../lib/i18n";
import { memberApiMessage, useMemberData } from "../../../lib/memberApi";
import { changeTeam, teamAddress } from "../../../lib/team";
import type {
  TeamCoupleDashboard,
  TeamCoupleInvitation,
  TeamCouplePerson,
} from "../../../lib/teamCouple";
import { positionLabel } from "../../../lib/yachtLabels";
import { AddPersonDialog } from "./AddPersonDialog";

const copy = {
  en: {
    dashboard: "Dashboard",
    title: "Couple or team",
    text: "Link up with your partner or the people you work with, and apply together for jobs that welcome couples and teams.",
    add: "Add a person",
    linked: "Linked with you",
    everybody:
      "When you apply together, everybody in this list is part of the application.",
    emptyTitle: "You are not linked with anyone yet",
    emptyText:
      "Ask for the other person’s Crew ID and add them. Once they accept, you can apply for jobs together.",
    paused: "Cannot apply at the moment",
    end: "End the link",
    endText: "You no longer apply together",
    endTitle: (name: string) => `End the link with ${name}?`,
    endMessage:
      "Applications you already sent together stay as they are. You can link up again at any time.",
    keep: "Keep",
    ended: (name: string) => `You are no longer linked with ${name}.`,
    waiting: "Waiting for an answer",
    asked: (moment: string) => `Sent: ${moment}`,
    cancel: "Cancel",
    cancelled: "Request cancelled.",
    ownId: "Give it to whoever wants to add you",
    copy: "Copy",
    copied: "Copied",
    otherTitle: "Couples and teams are for crew and captains",
    otherText:
      "They apply for jobs together. With your account you post jobs and answer applicants.",
    hiring: "My job posts",
  },
  tr: {
    dashboard: "Panel",
    title: "Çift veya ekip",
    text: "Eşinizle ya da birlikte çalıştığınız kişilerle bağlanın; çift ve ekip kabul eden ilanlara birlikte başvurun.",
    add: "Kişi ekle",
    linked: "Bağlı olduklarınız",
    everybody:
      "Birlikte başvurduğunuzda bu listedeki herkes başvuruya katılır.",
    emptyTitle: "Henüz kimseyle bağlı değilsiniz",
    emptyText:
      "Karşınızdakinin Crew ID’sini isteyip onu ekleyin. Kabul ettiğinde ilanlara birlikte başvurabilirsiniz.",
    paused: "Şu anda başvuramıyor",
    end: "Bağlantıyı kaldır",
    endText: "Artık birlikte başvurmazsınız",
    endTitle: (name: string) => `${name} ile bağlantınız kaldırılsın mı?`,
    endMessage:
      "Birlikte gönderdiğiniz başvurular olduğu gibi kalır. İstediğiniz zaman yeniden bağlanabilirsiniz.",
    keep: "Vazgeç",
    ended: (name: string) => `${name} ile bağlantınız kaldırıldı.`,
    waiting: "Yanıt bekleyenler",
    asked: (moment: string) => `Gönderildi: ${moment}`,
    cancel: "Geri çek",
    cancelled: "İstek geri çekildi.",
    ownId: "Sizi eklemek isteyen kişiye verin",
    copy: "Kopyala",
    copied: "Kopyalandı",
    otherTitle: "Çift ve ekipler mürettebat ve kaptanlar içindir",
    otherText:
      "İlanlara birlikte başvururlar. Bu hesapla ilan verir, başvuranlara yanıt verirsiniz.",
    hiring: "İlanlarım",
  },
} as const;

/** The people somebody applies for jobs with. */
export function TeamPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{
    dashboard: TeamCoupleDashboard;
  }>(teamAddress, { refreshSeconds: 60 });
  const [adding, setAdding] = useState(false);
  const back = { href: "/dashboard", label: c.dashboard };

  if (!data) {
    return (
      <Page width="narrow" busy={!error}>
        <PageHeader title={c.title} back={back} />
        {error?.code === "crew_only" ? (
          <EmptyState
            icon={Handshake}
            title={c.otherTitle}
            action={
              <ButtonLink href="/hiring" tone="primary">
                {c.hiring}
              </ButtonLink>
            }
          >
            {c.otherText}
          </EmptyState>
        ) : error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <Loading />
        )}
      </Page>
    );
  }

  const { ownCrewId, members, incomingInvites, outgoingInvites } =
    data.dashboard;
  const addButton = (
    <Button tone="primary" icon={UserPlus} onClick={() => setAdding(true)}>
      {c.add}
    </Button>
  );
  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        description={c.text}
        back={back}
        actions={members.length ? addButton : null}
      />
      <Stack>
        {incomingInvites.map((request) => (
          <TeamRequestOffer key={request.relationshipId} request={request} />
        ))}
        {members.length ? (
          <Card title={c.linked}>
            <Rows>
              {members.map((person) => (
                <PartnerRow key={person.relationshipId} person={person} />
              ))}
            </Rows>
            <CardFooter>
              <CardHint>{c.everybody}</CardHint>
            </CardFooter>
          </Card>
        ) : (
          <EmptyState icon={Handshake} title={c.emptyTitle} action={addButton}>
            {c.emptyText}
          </EmptyState>
        )}
        {outgoingInvites.length ? (
          <Card title={c.waiting}>
            <Rows>
              {outgoingInvites.map((request) => (
                <SentRequestRow
                  key={request.relationshipId}
                  request={request}
                />
              ))}
            </Rows>
          </Card>
        ) : null}
        <OwnCrewId crewId={ownCrewId} />
      </Stack>
      {adding ? <AddPersonDialog onClose={() => setAdding(false)} /> : null}
    </Page>
  );
}

function PartnerRow({ person }: { person: TeamCouplePerson }) {
  const { language } = useLanguage();
  const c = copy[language];
  const name = person.fullName;

  async function end() {
    const confirmed = await confirmAction({
      title: c.endTitle(name),
      message: c.endMessage,
      confirmLabel: c.end,
      cancelLabel: c.keep,
    });
    if (!confirmed) return;
    try {
      await changeTeam(person, "remove");
      notify.success(c.ended(name));
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
    }
  }

  return (
    <Row
      initials={initialsOf(name)}
      title={name}
      detail={[
        positionLabel(person.currentPosition, language),
        `Crew ID ${person.publicCrewId}`,
      ]
        .filter(Boolean)
        .join(" · ")}
      trailing={
        <>
          {person.isAvailable ? null : <Pill>{c.paused}</Pill>}
          <SafetyMenu
            subject={{ kind: "team", id: person.relationshipId }}
            title={name}
          >
            {(close) => (
              <Row
                icon={Unlink}
                title={c.end}
                detail={c.endText}
                onClick={() => {
                  close();
                  void end();
                }}
              />
            )}
          </SafetyMenu>
        </>
      }
    />
  );
}

/** Whoever was asked is named once they have accepted. */
function SentRequestRow({ request }: { request: TeamCoupleInvitation }) {
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setBusy(true);
    try {
      await changeTeam(request, "cancel");
      notify.success(c.cancelled);
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
      setBusy(false);
    }
  }

  return (
    <Row
      icon={Hourglass}
      tone="neutral"
      title={request.fullName}
      detail={c.asked(formatMoment(request.invitedAt, language))}
      trailing={
        <TextButton disabled={busy} onClick={() => void cancel()}>
          {c.cancel}
        </TextButton>
      }
    />
  );
}

function OwnCrewId({ crewId }: { crewId: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { copied, copy: copyText } = useCopy();
  return (
    <Card>
      <Rows>
        <Row
          icon={IdCard}
          title={`Crew ID ${crewId}`}
          detail={c.ownId}
          trailing={
            <Button
              size="small"
              icon={copied ? Check : Copy}
              onClick={() => void copyText(crewId)}
            >
              {copied ? c.copied : c.copy}
            </Button>
          }
        />
      </Rows>
    </Card>
  );
}
