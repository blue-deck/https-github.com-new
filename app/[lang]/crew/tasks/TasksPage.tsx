"use client";

import { ClipboardCheck, ListChecks } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { DuePill } from "../../../components/checklists/ChecklistParts";
import { DoneChecklists } from "../../../components/checklists/DoneChecklists";
import { InvitationOffer } from "../../../components/invitations/InvitationOffer";
import { useLanguage } from "../../../components/LanguageProvider";
import { ButtonLink } from "../../../components/ui/Button";
import { Card, CardFooter, Pill, Row, Rows } from "../../../components/ui/Card";
import { Segments } from "../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { useShowMore } from "../../../components/ui/useShowMore";
import { ServiceRow } from "../../../components/ServiceRow";
import { WorkRow } from "../../../components/WorkRow";
import {
  checklistDueState,
  checklistProgress,
  localDay,
  sortChecklists,
  type ChecklistRecord,
} from "../../../lib/checklists";
import type { CrewWorkspace } from "../../../lib/crewWorkspace";
import { useMemberData } from "../../../lib/memberApi";
import { sortServices } from "../../../lib/yachtCare";
import { sortWork } from "../../../lib/yachtWork";

const copy = {
  en: {
    title: "My tasks",
    dashboard: "Dashboard",
    filter: "Show",
    open: "To do",
    done: "Done",
    work: "Defects and work",
    services: "Maintenance",
    checklists: "Checklists",
    progress: (done: number, total: number) => `${done} of ${total} done`,
    again: "Sent back",
    openEmpty: "Nothing to do right now",
    openEmptyText:
      "Checklists from your captain and work that is given to you appear here.",
    doneEmpty: "Nothing completed yet",
    doneEmptyText: "Checklists that you complete stay here for 6 months.",
    toYachts: "My yachts",
  },
  tr: {
    title: "Görevlerim",
    dashboard: "Panel",
    filter: "Göster",
    open: "Yapılacak",
    done: "Biten",
    work: "Arızalar ve işler",
    services: "Bakım",
    checklists: "Kontrol listeleri",
    progress: (done: number, total: number) => `${done}/${total} yapıldı`,
    again: "Geri gönderildi",
    openEmpty: "Şu anda yapılacak iş yok",
    openEmptyText:
      "Kaptanınızın vereceği listeler ve size verilen işler burada görünür.",
    doneEmpty: "Henüz tamamlanan liste yok",
    doneEmptyText: "Tamamladığınız listeler 6 ay burada kalır.",
    toYachts: "Yatlarım",
  },
} as const;

const base = "/crew/tasks";
type View = "open" | "done";

/** Everything that waits for a member, whichever yacht it is on. */
export function TasksPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{ workspace: CrewWorkspace }>(
    "/api/crew/workspace",
    { refreshSeconds: 60 },
  );
  const view: View = useSearchParams().get("show") === "done" ? "done" : "open";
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
  const { checklists, work, services, finishedChecklists, invitations } =
    workspace;
  const counts: Record<View, number> = {
    open: checklists.length + work.length + services.length,
    done: finishedChecklists,
  };
  // The yacht only needs to be named when there are several.
  const yachts = new Set(
    [...checklists, ...work, ...services].map(({ yachtId }) => yachtId),
  );
  const showYacht = yachts.size > 1 || workspace.yachts.length > 1;
  return (
    <Page width="narrow">
      {header}
      <Stack>
        {invitations.map((invitation) => (
          <InvitationOffer key={invitation.token} invitation={invitation} />
        ))}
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
        {!counts[view] ? (
          <EmptyState
            icon={view === "open" ? ListChecks : ClipboardCheck}
            title={view === "open" ? c.openEmpty : c.doneEmpty}
            action={
              view === "open" ? (
                <ButtonLink href="/yachts">{c.toYachts}</ButtonLink>
              ) : null
            }
          >
            {view === "open" ? c.openEmptyText : c.doneEmptyText}
          </EmptyState>
        ) : view === "done" ? (
          <Card>
            <DoneChecklists
              address="/api/crew/checklists"
              base={base}
              detail={(checklist) => (showYacht ? checklist.yachtName : "")}
            />
          </Card>
        ) : (
          <>
            {work.length ? (
              <Card title={c.work}>
                <Rows>
                  {sortWork(work).map((entry) => (
                    <WorkRow
                      key={entry.id}
                      work={{ ...entry, personName: "" }}
                      href={`/yachts/${entry.yachtId}/work/${entry.id}`}
                      lead={showYacht ? entry.yachtName : ""}
                    />
                  ))}
                </Rows>
              </Card>
            ) : null}
            {services.length ? (
              <Card title={c.services}>
                <Rows>
                  {sortServices(services, ({ hours }) => hours, localDay()).map(
                    ({ service }) => (
                      <ServiceRow
                        key={service.id}
                        service={service}
                        hours={service.hours}
                        kind={service.equipmentKind}
                        detail={[
                          showYacht ? service.yachtName : "",
                          service.equipmentName,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        href={`/yachts/${service.yachtId}/maintenance/${service.equipmentId}`}
                      />
                    ),
                  )}
                </Rows>
              </Card>
            ) : null}
            {checklists.length ? (
              <OpenChecklists checklists={checklists} showYacht={showYacht} />
            ) : null}
          </>
        )}
      </Stack>
    </Page>
  );
}

function OpenChecklists({
  checklists,
  showYacht,
}: {
  checklists: ChecklistRecord[];
  showYacht: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { shown, more } = useShowMore(sortChecklists(checklists));
  return (
    <Card title={c.checklists}>
      <Rows>
        {shown.map((checklist) => {
          const { done, total } = checklistProgress(checklist);
          const late = checklistDueState(checklist) === "late";
          return (
            <Row
              key={checklist.id}
              href={`${base}/${checklist.id}`}
              icon={ClipboardCheck}
              tone={late ? "danger" : undefined}
              title={checklist.title}
              detail={[
                showYacht ? checklist.yachtName : "",
                c.progress(done, total),
              ]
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
        })}
      </Rows>
      {more ? <CardFooter>{more}</CardFooter> : null}
    </Card>
  );
}
