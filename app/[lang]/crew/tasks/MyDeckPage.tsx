"use client";

import {
  BookOpen,
  ClipboardCheck,
  Copy,
  IdCard,
  Ship,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { DuePill } from "../../../components/checklists/ChecklistParts";
import { DoneChecklists } from "../../../components/checklists/DoneChecklists";
import { InvitationOffer } from "../../../components/invitations/InvitationOffer";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button, ButtonLink } from "../../../components/ui/Button";
import {
  Card,
  CardFooter,
  Pill,
  Row,
  Rows,
} from "../../../components/ui/Card";
import { Segments } from "../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { useCopy } from "../../../components/ui/useCopy";
import { useShowMore } from "../../../components/ui/useShowMore";
import {
  checklistDueState,
  checklistProgress,
  sortChecklists,
  type ChecklistRecord,
} from "../../../lib/checklists";
import type { CrewWorkspace } from "../../../lib/crewWorkspace";
import { formatDay } from "../../../lib/dates";
import { useMemberData } from "../../../lib/memberApi";
import { positionLabel } from "../../../lib/yachtLabels";

const copy = {
  en: {
    title: "My Deck",
    dashboard: "Dashboard",
    checklists: "My checklists",
    filter: "Show",
    open: "To do",
    done: "Done",
    progress: (done: number, total: number) => `${done} of ${total} done`,
    again: "Sent back",
    openEmpty: "Nothing to do right now",
    openEmptyText: "New checklists from your captain appear here.",
    doneEmpty: "Nothing completed yet",
    doneEmptyText: "What you complete stays here for 6 months.",
    yachts: "My yachts",
    documents: (count: number) =>
      count === 1 ? "1 document" : `${count} documents`,
    log: "Yacht log",
    logText: "Your yachts and finished work in the order of time",
    noYachtTitle: "You are not on a yacht yet",
    noYachtText:
      "Give your captain your Crew ID. The invitation then appears here.",
    copyId: "Copy Crew ID",
    copied: "Copied",
    findJobs: "Find a job",
    noProfileTitle: "Create your crew profile first",
    noProfileText:
      "Captains need it to add you to their yacht. It takes a few minutes.",
    toProfile: "Create profile",
  },
  tr: {
    title: "Güvertem",
    dashboard: "Panel",
    checklists: "Kontrol listelerim",
    filter: "Göster",
    open: "Yapılacak",
    done: "Biten",
    progress: (done: number, total: number) => `${done}/${total} yapıldı`,
    again: "Geri gönderildi",
    openEmpty: "Şu anda yapılacak iş yok",
    openEmptyText: "Kaptanınızın vereceği yeni listeler burada görünür.",
    doneEmpty: "Henüz tamamlanan liste yok",
    doneEmptyText: "Tamamladıklarınız 6 ay burada kalır.",
    yachts: "Yatlarım",
    documents: (count: number) => `${count} belge`,
    log: "Yat günlüğü",
    logText: "Çalıştığınız yatlar ve bitirdiğiniz işler, tarih sırasıyla",
    noYachtTitle: "Henüz bir yatta değilsiniz",
    noYachtText:
      "Kaptanınıza Crew ID’nizi verin. Daveti gönderdiğinde burada görünür.",
    copyId: "Crew ID’yi kopyala",
    copied: "Kopyalandı",
    findJobs: "İş ara",
    noProfileTitle: "Önce mürettebat profilinizi oluşturun",
    noProfileText:
      "Kaptanlar sizi yata bununla ekler. Birkaç dakika sürer.",
    toProfile: "Profil oluştur",
  },
} as const;

const base = "/crew/tasks";
type View = "open" | "done";

export function MyDeckPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{ workspace: CrewWorkspace }>(
    "/api/crew/workspace",
    { refreshSeconds: 60 },
  );
  const header = (
    <PageHeader
      title={c.title}
      back={{ href: "/dashboard", label: c.dashboard }}
    />
  );

  if (!data) {
    return (
      <Page width="narrow" busy={!error}>
        {header}
        {error ? <ErrorState onRetry={() => void reload()} /> : <Loading />}
      </Page>
    );
  }

  const { workspace } = data;
  const { invitations, yachts, pastYachts } = workspace;
  const known = yachts.length + pastYachts.length > 0;
  return (
    <Page width="narrow">
      {header}
      <Stack>
        {invitations.map((invitation) => (
          <InvitationOffer key={invitation.token} invitation={invitation} />
        ))}
        {yachts.length ? (
          <Checklists
            open={workspace.checklists}
            finished={workspace.finishedChecklists}
            showYacht={yachts.length > 1}
          />
        ) : invitations.length ? null : (
          <NoYacht crewId={workspace.crewId} />
        )}
        {known ? (
          <Card title={c.yachts}>
            <Rows>
              {yachts.map((yacht) => (
                <Row
                  key={yacht.yachtId}
                  href={`${base}/yachts/${yacht.yachtId}`}
                  icon={Ship}
                  title={yacht.name}
                  detail={[
                    positionLabel(yacht.position, language),
                    yacht.captainName,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  trailing={
                    yacht.sharedDocuments ? (
                      <Pill>{c.documents(yacht.sharedDocuments)}</Pill>
                    ) : null
                  }
                />
              ))}
              {pastYachts.map((yacht) => (
                <Row
                  key={`${yacht.yachtId}-${yacht.since}`}
                  icon={Ship}
                  tone="neutral"
                  title={yacht.name}
                  detail={[
                    positionLabel(yacht.position, language),
                    [yacht.since, yacht.until]
                      .map((day) => formatDay(day, language))
                      .filter(Boolean)
                      .join(" – "),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
              <Row
                href={`${base}/log`}
                icon={BookOpen}
                title={c.log}
                detail={c.logText}
              />
            </Rows>
          </Card>
        ) : null}
      </Stack>
    </Page>
  );
}

function Checklists({
  open,
  finished,
  showYacht,
}: {
  open: ChecklistRecord[];
  finished: number;
  showYacht: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const view: View =
    useSearchParams().get("show") === "done" ? "done" : "open";
  const counts: Record<View, number> = { open: open.length, done: finished };
  const { shown, more } = useShowMore(sortChecklists(open));

  return (
    <Card title={c.checklists}>
      <Segments
        label={c.filter}
        value={view}
        options={(["open", "done"] as const).map((value) => ({
          value,
          label: c[value],
          count: counts[value],
        }))}
        onChange={(value) =>
          window.history.replaceState(
            null,
            "",
            value === "open" ? base : `${base}?show=${value}`,
          )
        }
      />
      {counts[view] && view === "done" ? (
        <DoneChecklists
          address="/api/crew/checklists"
          base={base}
          detail={(checklist) => (showYacht ? checklist.yachtName : "")}
        />
      ) : counts[view] ? (
        <>
          <Rows>
            {shown.map((checklist) => (
              <ChecklistRow
                key={checklist.id}
                checklist={checklist}
                showYacht={showYacht}
              />
            ))}
          </Rows>
          {more ? <CardFooter>{more}</CardFooter> : null}
        </>
      ) : (
        <EmptyState
          icon={ClipboardCheck}
          title={view === "open" ? c.openEmpty : c.doneEmpty}
        >
          {view === "open" ? c.openEmptyText : c.doneEmptyText}
        </EmptyState>
      )}
    </Card>
  );
}

function ChecklistRow({
  checklist,
  showYacht,
}: {
  checklist: ChecklistRecord;
  showYacht: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { done, total } = checklistProgress(checklist);
  const late = checklistDueState(checklist) === "late";
  return (
    <Row
      href={`${base}/${checklist.id}`}
      icon={ClipboardCheck}
      tone={late ? "danger" : undefined}
      title={checklist.title}
      detail={[showYacht ? checklist.yachtName : "", c.progress(done, total)]
        .filter(Boolean)
        .join(" · ")}
      trailing={
        checklist.returnedAt ? (
          <Pill tone="warning">{c.again}</Pill>
        ) : (
          <DuePill checklist={checklist} />
        )
      }
    />
  );
}

function NoYacht({ crewId }: { crewId: string | null }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { copied, copy: copyText } = useCopy();
  if (!crewId) {
    return (
      <EmptyState
        icon={IdCard}
        title={c.noProfileTitle}
        action={
          <ButtonLink tone="primary" href="/profile">
            {c.toProfile}
          </ButtonLink>
        }
      >
        {c.noProfileText}
      </EmptyState>
    );
  }
  return (
    <EmptyState
      icon={Ship}
      title={c.noYachtTitle}
      action={
        <>
          <Button
            tone="primary"
            icon={Copy}
            onClick={() => void copyText(crewId)}
          >
            {copied ? c.copied : `${c.copyId}: ${crewId}`}
          </Button>
          <ButtonLink href="/jobs">{c.findJobs}</ButtonLink>
        </>
      }
    >
      {c.noYachtText}
    </EmptyState>
  );
}
