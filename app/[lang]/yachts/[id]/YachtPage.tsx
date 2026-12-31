"use client";

import { ClipboardCheck, TriangleAlert } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { DuePill } from "../../../components/checklists/ChecklistParts";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button } from "../../../components/ui/Button";
import { Card, Pill, Row, Rows } from "../../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { Banner } from "../../../components/ui/Photo";
import { Loading } from "../../../components/ui/State";
import { Tile, Tiles } from "../../../components/ui/Tiles";
import { ServiceRow } from "../../../components/ServiceRow";
import { WorkRow } from "../../../components/WorkRow";
import { checklistDueState } from "../../../lib/checklists";
import { formatCountryWithFlag } from "../../../lib/countries";
import { notify } from "../../../lib/feedback";
import { refreshMemberData, useMemberData } from "../../../lib/memberApi";
import { positionLabel } from "../../../lib/yachtLabels";
import type { YachtOverview } from "../../../lib/yachtOverview";
import { yachtTypeLabel } from "../../../lib/yachtTypes";
import { sortWork } from "../../../lib/yachtWork";
import { YachtForm } from "../YachtForm";
import { DeleteYachtDialog } from "./DeleteYachtDialog";
import { modulesFor, yachtModules } from "./modules";
import { moduleState } from "./moduleState";
import { WorkDialog } from "./work/WorkDialog";
import { YachtDetails } from "./YachtDetails";
import { yachtAddress } from "./YachtFrame";
import { YachtProblem } from "./YachtProblem";

const copy = {
  en: {
    back: "My yachts",
    report: "Report a defect",
    mine: "Your tasks here",
    tasks: (done: number, total: number) => `${done} of ${total} done`,
    sentBack: "Sent back",
    saved: "Yacht details saved.",
    deleted: "Yacht deleted.",
  },
  tr: {
    back: "Yatlarım",
    report: "Arıza bildir",
    mine: "Buradaki görevleriniz",
    tasks: (done: number, total: number) => `${done}/${total} yapıldı`,
    sentBack: "Geri gönderildi",
    saved: "Yat bilgileri kaydedildi.",
    deleted: "Yat silindi.",
  },
} as const;

/** A yacht as whoever opens it needs it: every part, and what waits there. */
export function YachtPage() {
  const yachtId = String(useParams()?.id || "");
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, old, reload, change } = useMemberData<YachtOverview>(
    yachtAddress(yachtId),
    { refreshSeconds: 60 },
  );
  const [window, setWindow] = useState<"edit" | "delete" | "report" | null>(
    null,
  );

  if (!data) {
    return (
      <Page busy={!error}>
        {error ? (
          <YachtProblem error={error} onRetry={() => void reload()} />
        ) : (
          <Loading rows={4} />
        )}
      </Page>
    );
  }

  const { yacht, place, boarding } = data;
  const base = `/yachts/${yachtId}`;
  const names = modulesFor(place).filter((name) => name !== "overview");
  const close = () => setWindow(null);

  return (
    <Page>
      <PageHeader
        title={yacht.name}
        description={(boarding
          ? [positionLabel(boarding.position, language), boarding.captainName]
          : [
              yacht.yachtType ? yachtTypeLabel(yacht.yachtType, language) : "",
              yacht.model || "",
              formatCountryWithFlag(yacht.flag || "", language),
            ]
        )
          .filter(Boolean)
          .join(" · ")}
        back={{ href: "/yachts", label: c.back }}
        actions={
          <Button
            tone="primary"
            icon={TriangleAlert}
            onClick={() => setWindow("report")}
          >
            {c.report}
          </Button>
        }
      />
      <Stack>
        {yacht.photoUrl ? (
          <Banner link={yacht.photoUrl} alt={yacht.name} />
        ) : null}
        <Tiles label={yacht.name} count={names.length}>
          {names.map((name) => {
            const { path, icon, [language]: title } = yachtModules[name];
            const { text, waits, tone } = moduleState(name, data, language);
            return (
              <Tile
                key={name}
                href={base + path}
                icon={icon}
                title={title}
                state={text}
                waits={waits}
                tone={tone}
              />
            );
          })}
        </Tiles>
        <OwnTasks overview={data} base={base} />
        <YachtDetails
          overview={data}
          locked={old}
          onEdit={() => setWindow("edit")}
          onDelete={() => setWindow("delete")}
        />
      </Stack>

      {window === "edit" ? (
        <YachtForm
          yacht={yacht}
          onClose={close}
          onSaved={(saved) => {
            change((current) => ({ ...current, yacht: saved }));
            refreshMemberData("/api/yachts", "/api/account/");
            notify.success(c.saved);
            close();
          }}
        />
      ) : null}
      {window === "delete" ? (
        <DeleteYachtDialog
          yachtId={yachtId}
          name={yacht.name}
          onClose={close}
          onDeleted={() => {
            refreshMemberData("/api/yachts", "/api/account/");
            notify.success(c.deleted);
            router.replace("/yachts");
          }}
        />
      ) : null}
      {window === "report" ? (
        <WorkDialog
          help={{
            yachtId,
            isCaptain: place === "captain",
            me: { profileId: "" },
            people: [],
            places: [],
          }}
          department={boarding?.department}
          onClose={close}
          onSaved={() => refreshMemberData(`/api/yachts/${yachtId}`)}
        />
      ) : null}
    </Page>
  );
}

/** Checklists and work that were given to whoever looks at the page. */
function OwnTasks({
  overview: { mine },
  base,
}: {
  overview: YachtOverview;
  base: string;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  if (!mine.checklists.length && !mine.work.length && !mine.services.length) {
    return null;
  }
  return (
    <Card title={c.mine}>
      <Rows>
        {sortWork(mine.work).map((work) => (
          <WorkRow
            key={work.id}
            work={{ ...work, personName: "" }}
            href={`${base}/work/${work.id}`}
          />
        ))}
        {mine.services.map((service) => (
          <ServiceRow
            key={service.id}
            service={service}
            hours={service.hours}
            kind={service.equipmentKind}
            detail={service.equipmentName}
            href={`${base}/maintenance/${service.equipmentId}`}
          />
        ))}
        {mine.checklists.map((checklist) => {
          const due = { completed: false, dueDate: checklist.dueDate };
          return (
            <Row
              key={checklist.id}
              href={`/crew/tasks/${checklist.id}`}
              icon={ClipboardCheck}
              tone={checklistDueState(due) === "late" ? "danger" : undefined}
              title={checklist.title}
              detail={c.tasks(checklist.done, checklist.total)}
              trailing={
                checklist.sentBack ? (
                  <Pill tone="warning">{c.sentBack}</Pill>
                ) : (
                  <DuePill checklist={due} />
                )
              }
            />
          );
        })}
      </Rows>
    </Card>
  );
}
