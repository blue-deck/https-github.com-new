"use client";

import { Mail, TriangleAlert, UserPlus, Users } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button } from "../../../../components/ui/Button";
import {
  Card,
  initialsOf,
  Pill,
  Row,
  Rows,
} from "../../../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import { EmptyState, Loading, Note } from "../../../../components/ui/State";
import { formatDay } from "../../../../lib/dates";
import { worstExpiryState } from "../../../../lib/expiryAlerts";
import { refreshMemberData, useMemberData } from "../../../../lib/memberApi";
import type {
  YachtCrewmates,
  YachtCrewMember,
  YachtCrewOverview,
  YachtInvitation,
} from "../../../../lib/yachtCrew";
import { positionLabel } from "../../../../lib/yachtLabels";
import { YachtProblem } from "../YachtProblem";
import { CrewMemberDialog } from "./CrewMemberDialog";
import { InvitationDialog } from "./InvitationDialog";
import { InviteCrewDialog } from "./InviteCrewDialog";

const copy = {
  en: {
    title: "Crew",
    yacht: "Yacht",
    invite: "Invite crew",
    onBoard: "On board",
    invitations: "Invitations",
    paused: "Inviting crew is paused",
    pausedText:
      "BlueDeck has paused your invitations. Your crew and checklists keep working. Please contact us if you have questions.",
    emptyTitle: "Nobody on board yet",
    emptyText:
      "Invite your crew by Crew ID or email. Once they accept, you can give them checklists and see when their papers expire.",
    waiting: (day: string) => `Waiting until ${day}`,
    expired: "Not answered",
    declined: "Declined",
    paperExpired: "Papers expired",
    paperSoon: "Papers expire soon",
  },
  tr: {
    title: "Mürettebat",
    yacht: "Yat",
    invite: "Davet et",
    onBoard: "Yattakiler",
    invitations: "Davetler",
    paused: "Davet gönderimi durduruldu",
    pausedText:
      "BlueDeck davetlerinizi durdurdu. Ekibiniz ve kontrol listeleriniz çalışmaya devam eder. Sorunuz varsa bize yazın.",
    emptyTitle: "Yatta henüz kimse yok",
    emptyText:
      "Ekibinizi Crew ID veya e-posta ile davet edin. Kabul ettiklerinde onlara kontrol listesi verebilir, belgelerinin ne zaman dolacağını görebilirsiniz.",
    waiting: (day: string) => `${day} tarihine kadar bekliyor`,
    expired: "Yanıt gelmedi",
    declined: "Reddetti",
    paperExpired: "Belge süresi doldu",
    paperSoon: "Belgesi yakında doluyor",
  },
} as const;

export function YachtCrewPage() {
  const yachtId = String(useParams()?.id || "");
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<
    YachtCrewOverview | YachtCrewmates
  >(`/api/yachts/${yachtId}/crew`, { refreshSeconds: 60 });
  const [inviting, setInviting] = useState(false);
  const [member, setMember] = useState<YachtCrewMember | null>(null);
  const [invitation, setInvitation] = useState<YachtInvitation | null>(null);

  const changed = () => refreshMemberData(`/api/yachts/${yachtId}`);

  if (!data) {
    return (
      <Page width="narrow" busy={!error}>
        {error ? (
          <YachtProblem error={error} onRetry={() => void reload()} />
        ) : (
          <>
            <PageHeader
              title={c.title}
              back={{ href: `/yachts/${yachtId}`, label: c.yacht }}
            />
            <Loading />
          </>
        )}
      </Page>
    );
  }

  const back = {
    href: `/yachts/${yachtId}`,
    label: data.yacht.name || c.yacht,
  };
  if (!data.isCaptain) {
    return (
      <Page width="narrow">
        <PageHeader title={c.title} back={back} />
        <Card title={c.onBoard}>
          <Rows>
            {data.people.map((person) => (
              <Row
                key={person.profileId}
                initials={initialsOf(person.name)}
                title={person.name}
                detail={positionLabel(person.position, language)}
              />
            ))}
          </Rows>
        </Card>
      </Page>
    );
  }

  const paused = data.invitationAccess === "paused";
  const inviteButton = (tone: "primary" | "secondary") => (
    <Button tone={tone} icon={UserPlus} onClick={() => setInviting(true)}>
      {c.invite}
    </Button>
  );

  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        back={back}
        actions={
          !paused && data.members.length ? inviteButton("primary") : null
        }
      />
      <Stack>
        {paused ? (
          <Note tone="warning" title={c.paused}>
            {c.pausedText}
          </Note>
        ) : null}

        {data.members.length ? (
          <Card title={c.onBoard}>
            <Rows>
              {data.members.map((person) => (
                <Row
                  key={person.membershipId}
                  initials={initialsOf(person.name)}
                  title={person.name}
                  detail={positionLabel(person.position, language)}
                  trailing={<PaperWarning member={person} />}
                  onClick={() => setMember(person)}
                />
              ))}
            </Rows>
          </Card>
        ) : (
          <EmptyState
            icon={Users}
            title={c.emptyTitle}
            action={paused ? null : inviteButton("primary")}
          >
            {c.emptyText}
          </EmptyState>
        )}

        {data.invitations.length ? (
          <Card title={c.invitations}>
            <Rows>
              {data.invitations.map((item) => (
                <Row
                  key={item.id}
                  icon={Mail}
                  tone="neutral"
                  title={item.recipient}
                  detail={[
                    positionLabel(item.position, language),
                    item.status === "pending"
                      ? c.waiting(formatDay(item.expiresAt, language))
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  trailing={
                    item.status === "pending" ? null : (
                      <Pill
                        tone={item.status === "declined" ? "danger" : "neutral"}
                      >
                        {item.status === "declined" ? c.declined : c.expired}
                      </Pill>
                    )
                  }
                  onClick={() => setInvitation(item)}
                />
              ))}
            </Rows>
          </Card>
        ) : null}
      </Stack>

      {inviting ? (
        <InviteCrewDialog
          yachtId={yachtId}
          onClose={() => setInviting(false)}
          onSent={changed}
        />
      ) : null}
      {member ? (
        <CrewMemberDialog
          yachtId={yachtId}
          member={member}
          onClose={() => setMember(null)}
          onChanged={changed}
        />
      ) : null}
      {invitation ? (
        <InvitationDialog
          yachtId={yachtId}
          invitation={invitation}
          onClose={() => setInvitation(null)}
          onChanged={changed}
        />
      ) : null}
    </Page>
  );
}

/** Only says something when a paper has expired or will within three months. */
function PaperWarning({ member }: { member: YachtCrewMember }) {
  const { language } = useLanguage();
  const c = copy[language];
  const state = worstExpiryState(member.papers);
  if (state === "expired") {
    return (
      <Pill tone="danger" icon={TriangleAlert}>
        {c.paperExpired}
      </Pill>
    );
  }
  return state === "soon" ? <Pill tone="warning">{c.paperSoon}</Pill> : null;
}
