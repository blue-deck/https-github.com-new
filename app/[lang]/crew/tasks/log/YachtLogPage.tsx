"use client";

import {
  Anchor,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Download,
  LogOut,
} from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button } from "../../../../components/ui/Button";
import { Card, Row, Rows } from "../../../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import {
  EmptyState,
  ErrorState,
  Loading,
} from "../../../../components/ui/State";
import { useShowMore } from "../../../../components/ui/useShowMore";
import { localDay, type FinishedChecklist } from "../../../../lib/checklists";
import { crewLog, type CrewLogEntry } from "../../../../lib/crewLog";
import type { CrewWorkspace } from "../../../../lib/crewWorkspace";
import { formatDay, formatMoment } from "../../../../lib/dates";
import { notify } from "../../../../lib/feedback";
import { useMemberData } from "../../../../lib/memberApi";
import { offerReload } from "../../../../lib/missingPart";

const copy = {
  en: {
    title: "My work on board",
    back: "My yachts",
    download: "Save as PDF",
    failed: "The PDF could not be created. Please try again.",
    emptyTitle: "Nothing is written down yet",
    emptyText:
      "Your yachts and the work you finish are written down here by themselves.",
    file: "work-on-board",
  },
  tr: {
    title: "Yatlardaki çalışmalarım",
    back: "Yatlarım",
    download: "PDF kaydet",
    failed: "PDF oluşturulamadı. Lütfen tekrar deneyin.",
    emptyTitle: "Henüz bir kayıt yok",
    emptyText:
      "Çalıştığınız yatlar ve bitirdiğiniz işler buraya kendiliğinden yazılır.",
    file: "yatlardaki-calismalar",
  },
} as const;

const looks: Record<
  CrewLogEntry["kind"],
  { icon: typeof Anchor; tone: "info" | "success" | "neutral" }
> = {
  joined: { icon: Anchor, tone: "info" },
  left: { icon: LogOut, tone: "neutral" },
  received: { icon: ClipboardList, tone: "info" },
  completed: { icon: ClipboardCheck, tone: "success" },
};

export function YachtLogPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const deck = useMemberData<{ workspace: CrewWorkspace }>(
    "/api/crew/workspace",
  );
  const finished = useMemberData<{ checklists: FinishedChecklist[] }>(
    "/api/crew/checklists?finished=1",
  );
  const workspace = finished.data ? deck.data?.workspace : undefined;
  const failed = Boolean(deck.error || finished.error);
  const [saving, setSaving] = useState(false);
  const entries = workspace
    ? crewLog(
        {
          ...workspace,
          checklists: [
            ...workspace.checklists,
            ...(finished.data?.checklists || []),
          ],
        },
        language,
      )
    : [];
  const { shown, more } = useShowMore(entries, 50);

  async function save() {
    if (!workspace) return;
    setSaving(true);
    try {
      const { downloadYachtLogPdfDocument } =
        await import("../../../../lib/operationsPdf");
      await downloadYachtLogPdfDocument(entries, {
        language,
        crewName: workspace.name,
        fileName: `bluedeck-${c.file}-${localDay()}.pdf`,
      });
    } catch (error) {
      if (!offerReload(error)) notify.error(c.failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page width="narrow" busy={!workspace && !failed}>
      <PageHeader
        title={c.title}
        back={{ href: "/yachts", label: c.back }}
        actions={
          entries.length ? (
            <Button
              icon={Download}
              pending={saving}
              onClick={() => void save()}
            >
              {c.download}
            </Button>
          ) : null
        }
      />
      {!workspace ? (
        failed ? (
          <ErrorState
            onRetry={() => {
              void deck.reload();
              void finished.reload();
            }}
          />
        ) : (
          <Loading rows={6} />
        )
      ) : entries.length ? (
        <Stack>
          <Card>
            <Rows>
              {shown.map((entry) => (
                <Row
                  key={entry.id}
                  icon={looks[entry.kind].icon}
                  tone={looks[entry.kind].tone}
                  title={entry.title}
                  detail={entry.detail}
                  trailing={
                    <time dateTime={entry.date}>
                      {entry.date.length === 10
                        ? formatDay(entry.date, language)
                        : formatMoment(entry.date, language)}
                    </time>
                  }
                />
              ))}
            </Rows>
          </Card>
          {more}
        </Stack>
      ) : (
        <EmptyState icon={BookOpen} title={c.emptyTitle}>
          {c.emptyText}
        </EmptyState>
      )}
    </Page>
  );
}
