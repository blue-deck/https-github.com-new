"use client";

import { ClipboardCheck, ClipboardList, Plus, Repeat } from "lucide-react";
import { useParams, useSearchParams } from "next/navigation";
import {
  DuePill,
  repeatLabel,
} from "../../../../components/checklists/ChecklistParts";
import { DoneChecklists } from "../../../../components/checklists/DoneChecklists";
import { useLanguage } from "../../../../components/LanguageProvider";
import { ButtonLink } from "../../../../components/ui/Button";
import { Card, Row, Rows } from "../../../../components/ui/Card";
import { Segments } from "../../../../components/ui/Form";
import { Page, PageHeader, Stack } from "../../../../components/ui/Page";
import { EmptyState, Loading } from "../../../../components/ui/State";
import {
  checklistDueState,
  checklistProgress,
  sortChecklists,
  type ChecklistRecord,
  type YachtChecklists,
} from "../../../../lib/checklists";
import { useMemberData } from "../../../../lib/memberApi";
import { YachtProblem } from "../YachtProblem";

const copy = {
  en: {
    title: "Checklists",
    yacht: "Yacht",
    create: "New checklist",
    filter: "Show",
    open: "Open",
    done: "Done",
    repeating: "Repeating",
    tasksDone: (done: number, total: number) => `${done} of ${total} done`,
    openEmpty: "No open checklists",
    openEmptyText:
      "Write down what has to be done, choose who does it, and see here what is finished.",
    doneEmpty: "Nothing completed yet",
    doneEmptyText:
      "Completed checklists stay here for 6 months, with the names, times and photos of every task.",
    repeatingEmpty: "Nothing repeats yet",
    repeatingEmptyText:
      "Choose “Every day”, “Every week” or “Every month” for a new checklist and BlueDeck hands it out again by itself.",
    kept: "Completed checklists are kept for 6 months.",
    crewOpenEmpty: "No checklist for you right now",
    crewOpenEmptyText: "New checklists from your captain appear here.",
  },
  tr: {
    title: "Kontrol listeleri",
    yacht: "Yat",
    create: "Yeni liste",
    filter: "Göster",
    open: "Açık",
    done: "Biten",
    repeating: "Tekrar eden",
    tasksDone: (done: number, total: number) => `${done}/${total} yapıldı`,
    openEmpty: "Açık liste yok",
    openEmptyText:
      "Yapılacakları yazın, kimin yapacağını seçin; neyin bittiğini buradan görün.",
    doneEmpty: "Henüz tamamlanan liste yok",
    doneEmptyText:
      "Tamamlanan listeler her görevin adı, saati ve fotoğraflarıyla 6 ay burada kalır.",
    repeatingEmpty: "Tekrar eden liste yok",
    repeatingEmptyText:
      "Yeni bir liste için “Her gün”, “Her hafta” veya “Her ay” seçin; BlueDeck listeyi kendiliğinden yeniden verir.",
    kept: "Tamamlanan listeler 6 ay saklanır.",
    crewOpenEmpty: "Şu anda size verilen liste yok",
    crewOpenEmptyText: "Kaptanınızın vereceği yeni listeler burada görünür.",
  },
} as const;

const views = ["open", "done", "repeating"] as const;
type View = (typeof views)[number];

export function ChecklistsPage() {
  const yachtId = String(useParams()?.id || "");
  const requested = useSearchParams().get("show");
  const view = views.find((item) => item === requested) || "open";
  const { language } = useLanguage();
  const c = copy[language];
  const path = `/api/yachts/${yachtId}/checklists`;
  const { data, error, reload } = useMemberData<YachtChecklists>(path, {
    refreshSeconds: 30,
  });
  const base = `/yachts/${yachtId}/checklists`;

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

  const counts: Record<View, number> = {
    open: data.open.length,
    done: data.finished,
    repeating: data.repeating.length,
  };

  const { isCaptain } = data;
  // The crew opens a checklist where it is worked on.
  const opens = isCaptain ? base : "/crew/tasks";
  const createButton = isCaptain ? (
    <ButtonLink tone="primary" icon={Plus} href={`${base}/new`}>
      {c.create}
    </ButtonLink>
  ) : null;
  const empty = {
    open: {
      icon: ClipboardList,
      title: isCaptain ? c.openEmpty : c.crewOpenEmpty,
      text: isCaptain ? c.openEmptyText : c.crewOpenEmptyText,
    },
    done: { icon: ClipboardCheck, title: c.doneEmpty, text: c.doneEmptyText },
    repeating: {
      icon: Repeat,
      title: c.repeatingEmpty,
      text: c.repeatingEmptyText,
    },
  }[view];

  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        back={{ href: `/yachts/${yachtId}`, label: data.yacht.name || c.yacht }}
        actions={counts.open || counts.done ? createButton : null}
      />
      <Stack>
        <Segments
          label={c.filter}
          value={view}
          options={views
            // Only the captain decides what repeats.
            .filter((value) => isCaptain || value !== "repeating")
            .map((value) => ({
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
        {counts[view] ? (
          <Card>
            {view === "done" ? (
              <DoneChecklists
                address={path}
                base={opens}
                detail={(checklist) =>
                  isCaptain ? checklist.assigneeName : ""
                }
              />
            ) : (
              <Rows>
                {(view === "open"
                  ? sortChecklists(data.open)
                  : data.repeating
                ).map((checklist) => (
                  <ChecklistRow
                    key={checklist.id}
                    checklist={
                      isCaptain ? checklist : { ...checklist, assigneeName: "" }
                    }
                    repeating={view === "repeating"}
                    href={`${opens}/${checklist.id}`}
                  />
                ))}
              </Rows>
            )}
          </Card>
        ) : (
          <EmptyState
            icon={empty.icon}
            title={empty.title}
            action={view === "done" ? null : createButton}
          >
            {empty.text}
          </EmptyState>
        )}
        {view === "done" && counts.done ? <p>{c.kept}</p> : null}
      </Stack>
    </Page>
  );
}

function ChecklistRow({
  checklist,
  repeating,
  href,
}: {
  checklist: ChecklistRecord;
  repeating: boolean;
  href: string;
}) {
  const { language } = useLanguage();
  const { done, total } = checklistProgress(checklist);
  const late = checklistDueState(checklist) === "late";
  const detail = repeating
    ? repeatLabel(checklist.frequency, language)
    : copy[language].tasksDone(done, total);
  return (
    <Row
      href={href}
      icon={repeating ? Repeat : ClipboardCheck}
      tone={late && !repeating ? "danger" : undefined}
      title={checklist.title}
      detail={[checklist.assigneeName, detail].filter(Boolean).join(" · ")}
      trailing={repeating ? null : <DuePill checklist={checklist} />}
    />
  );
}
