"use client";

import { CircleCheckBig, ClipboardCheck, Download } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import {
  DuePill,
  repeatLabel,
} from "../../../../components/checklists/ChecklistParts";
import {
  ChecklistProgress,
  TaskList,
} from "../../../../components/checklists/ChecklistView";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button, ButtonLink } from "../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
} from "../../../../components/ui/Card";
import { FormError } from "../../../../components/ui/Form";
import {
  ActionRow,
  Page,
  PageHeader,
  Stack,
} from "../../../../components/ui/Page";
import {
  EmptyState,
  ErrorState,
  Loading,
  Note,
} from "../../../../components/ui/State";
import {
  canChangeProof,
  checklistProgress,
  type ChecklistRecord,
  type ChecklistTaskRecord,
} from "../../../../lib/checklists";
import { formatMoment } from "../../../../lib/dates";
import { notify } from "../../../../lib/feedback";
import {
  memberApi,
  MemberApiError,
  refreshMemberData,
  useMemberData,
} from "../../../../lib/memberApi";
import { offerReload } from "../../../../lib/missingPart";
import { createSafeStoragePath } from "../../../../lib/storage";
import { useStoredFiles } from "../../../../lib/storedFiles";
import { CrewTask } from "./CrewTask";

const copy = {
  en: {
    back: "My Deck",
    goneTitle: "This checklist no longer exists",
    goneText:
      "The captain deleted it, you left the yacht, or its storage period of 6 months has ended.",
    toMyDeck: "Back to My Deck",
    returnedTitle: "Your captain sent this back",
    returnedText: "Please do the open tasks again.",
    received: (moment: string) => `Received: ${moment}`,
    completedAt: (moment: string) => `Completed: ${moment}`,
    note: "Captain’s note",
    tasks: "Tasks",
    complete: "Complete checklist",
    left: (count: number) =>
      count === 1 ? "1 task left" : `${count} tasks left`,
    completeFailed: "The checklist could not be completed. Please try again.",
    completed: "Checklist completed. Your captain can see it now.",
    proofHint: "You can still add or replace photos for 24 hours.",
    pdf: "Save as PDF",
    pdfFailed: "The PDF could not be created. Please try again.",
  },
  tr: {
    back: "Güvertem",
    goneTitle: "Bu liste artık yok",
    goneText:
      "Kaptan silmiş olabilir, yattan ayrılmış olabilirsiniz ya da 6 aylık saklama süresi dolmuştur.",
    toMyDeck: "Güvertem’e dön",
    returnedTitle: "Kaptanınız bu listeyi geri gönderdi",
    returnedText: "Lütfen açık görevleri yeniden yapın.",
    received: (moment: string) => `Geldi: ${moment}`,
    completedAt: (moment: string) => `Tamamlandı: ${moment}`,
    note: "Kaptanın notu",
    tasks: "Görevler",
    complete: "Listeyi tamamla",
    left: (count: number) => `${count} görev kaldı`,
    completeFailed: "Liste tamamlanamadı. Lütfen tekrar deneyin.",
    completed: "Liste tamamlandı. Kaptanınız artık görebilir.",
    proofHint:
      "24 saat boyunca fotoğraf ekleyebilir ya da değiştirebilirsiniz.",
    pdf: "PDF kaydet",
    pdfFailed: "PDF oluşturulamadı. Lütfen tekrar deneyin.",
  },
} as const;

const myDeck = "/crew/tasks";

export function CrewChecklistPage() {
  const checklistId = String(useParams()?.checklistId || "");
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const path = `/api/crew/checklists/${checklistId}`;
  const { data, error, reload, change } = useMemberData<{
    checklist: ChecklistRecord;
  }>(path, { refreshSeconds: 60 });
  const photos = useStoredFiles("task-photos");
  const [busy, setBusy] = useState<"complete" | "pdf" | null>(null);
  const [problem, setProblem] = useState("");

  if (!data || error?.code === "checklist_not_found") {
    return (
      <Page width="narrow" busy={!error}>
        {!error ? (
          <Loading />
        ) : error.code === "checklist_not_found" ? (
          <EmptyState
            icon={ClipboardCheck}
            level={1}
            title={c.goneTitle}
            action={
              <ButtonLink tone="primary" href={myDeck}>
                {c.toMyDeck}
              </ButtonLink>
            }
          >
            {c.goneText}
          </EmptyState>
        ) : (
          <ErrorState onRetry={() => void reload()} />
        )}
      </Page>
    );
  }

  const { checklist } = data;
  const open = !checklist.completed;
  const { done, total } = checklistProgress(checklist);
  const left = total - done;
  const proofOpen = canChangeProof(checklist);

  function changeTask(id: string, update: Partial<ChecklistTaskRecord>) {
    change((current) => ({
      ...current,
      checklist: {
        ...current.checklist,
        tasks: current.checklist.tasks.map((task) =>
          task.id === id ? { ...task, ...update } : task,
        ),
      },
    }));
  }

  /** Changes this checklist, or shows what became of it in the meantime. */
  async function save<Answer>(address: string, body: Record<string, unknown>) {
    try {
      return await memberApi<Answer>(address, { method: "PATCH", body });
    } catch (error) {
      if (error instanceof MemberApiError && [404, 409].includes(error.status))
        void reload();
      throw error;
    }
  }

  async function toggle(task: ChecklistTaskRecord) {
    const completed = !task.completed;
    const { completedAt } = await save<{ completedAt: string | null }>(
      `${path}/tasks/${task.id}`,
      { completed },
    );
    changeTask(task.id, {
      completed,
      completedAt,
      completedByName: completed ? checklist.assigneeName : null,
    });
    refreshMemberData("/api/crew/workspace");
  }

  async function addProof(task: ChecklistTaskRecord, photo: File) {
    const photoPath = await photos.store(
      photo,
      createSafeStoragePath(`${checklist.yachtId}/${task.id}`, photo, "after"),
    );
    await photos.send([photoPath], () =>
      save(`${path}/tasks/${task.id}`, { photoPath }),
    );
    changeTask(task.id, {
      afterPhotoPath: photoPath,
      afterPhoto: URL.createObjectURL(photo),
    });
  }

  async function complete() {
    setProblem("");
    setBusy("complete");
    try {
      await save(path, { action: "complete" });
      notify.success(c.completed);
      router.replace(myDeck);
      refreshMemberData("/api/crew");
    } catch {
      setProblem(c.completeFailed);
      setBusy(null);
    }
  }

  async function savePdf() {
    setBusy("pdf");
    try {
      // Loaded again, because a photo link only works for a while.
      const [fresh, { downloadChecklistsPdf }] = await Promise.all([
        memberApi<{ checklist: ChecklistRecord }>(path),
        import("../../../../lib/checklistPdf"),
      ]);
      await downloadChecklistsPdf([fresh.checklist], language);
    } catch (error) {
      if (!offerReload(error)) notify.error(c.pdfFailed);
    } finally {
      setBusy(null);
    }
  }

  const history = [
    checklist.repeating ? repeatLabel(checklist.frequency, language) : "",
    c.received(formatMoment(checklist.createdAt, language)),
    checklist.completedAt
      ? c.completedAt(formatMoment(checklist.completedAt, language))
      : "",
  ].filter(Boolean);

  return (
    <Page width="narrow">
      <PageHeader
        title={checklist.title}
        description={[checklist.yachtName, checklist.senderName]
          .filter(Boolean)
          .join(" · ")}
        back={{ href: myDeck, label: c.back }}
      />
      <Stack>
        {open && checklist.returnedAt ? (
          <Note tone="warning" title={c.returnedTitle}>
            {checklist.returnedNote || c.returnedText}
          </Note>
        ) : null}
        {checklist.captainNote ? (
          <Note title={c.note}>{checklist.captainNote}</Note>
        ) : null}
        <Card title={c.tasks} actions={<DuePill checklist={checklist} />}>
          <CardBody>
            <ChecklistProgress checklist={checklist} />
          </CardBody>
          <TaskList>
            {checklist.tasks.map((task) => (
              <CrewTask
                key={task.id}
                task={task}
                open={open}
                proofOpen={proofOpen}
                onToggle={() => toggle(task)}
                onProof={(photo) => addProof(task, photo)}
              />
            ))}
          </TaskList>
          <CardFooter>
            <CardHint>{history.join(" · ")}</CardHint>
          </CardFooter>
        </Card>
        {open ? (
          <div>
            <Button
              tone="primary"
              wide
              icon={CircleCheckBig}
              pending={busy === "complete"}
              disabled={left > 0 || !total}
              onClick={() => void complete()}
            >
              {left > 0 ? c.left(left) : c.complete}
            </Button>
            <FormError message={problem} />
          </div>
        ) : (
          <>
            {proofOpen ? <Note>{c.proofHint}</Note> : null}
            <ActionRow>
              <Button
                icon={Download}
                pending={busy === "pdf"}
                onClick={() => void savePdf()}
              >
                {c.pdf}
              </Button>
            </ActionRow>
          </>
        )}
      </Stack>
    </Page>
  );
}
