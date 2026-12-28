"use client";

import { ClipboardList, Copy, Download, RotateCcw, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import {
  DuePill,
  repeatLabel,
} from "../../../../../components/checklists/ChecklistParts";
import {
  ChecklistProgress,
  TaskList,
  TaskResult,
} from "../../../../../components/checklists/ChecklistView";
import { useLanguage } from "../../../../../components/LanguageProvider";
import {
  Button,
  ButtonLink,
  TextButton,
} from "../../../../../components/ui/Button";
import { Card, CardBody, Facts } from "../../../../../components/ui/Card";
import {
  ActionRow,
  Page,
  PageHeader,
  Stack,
} from "../../../../../components/ui/Page";
import { EmptyState, Loading, Note } from "../../../../../components/ui/State";
import type { ChecklistRecord } from "../../../../../lib/checklists";
import { formatMoment } from "../../../../../lib/dates";
import { confirmAction, notify } from "../../../../../lib/feedback";
import {
  memberApi,
  MemberApiError,
  refreshMemberData,
  useMemberData,
} from "../../../../../lib/memberApi";
import { offerReload } from "../../../../../lib/missingPart";
import { YachtProblem } from "../../YachtProblem";
import { checklistProblem } from "../checklistTexts";
import { DueDateDialog, RedoDialog } from "./ChecklistDialogs";

const copy = {
  en: {
    back: "Checklists",
    goneTitle: "This checklist no longer exists",
    goneText: "It was deleted, or its storage period of 6 months has ended.",
    toList: "Show all checklists",
    who: "For",
    doneBy: "Done by",
    due: "Due date",
    noDue: "No date",
    change: "Change",
    repeats: "Repeats",
    stop: "Stop",
    sent: "Sent",
    completed: "Completed",
    noteTitle: "Your note",
    returnedTitle: "Sent back to be finished",
    tasks: "Tasks",
    useAgain: "Use again",
    pdf: "Save as PDF",
    pdfFailed: "The PDF could not be created. Please try again.",
    redo: "Ask to redo something",
    remove: "Delete checklist",
    removeTitle: "Delete this checklist?",
    removeText:
      "It disappears for you and the crew member, together with its photos. This cannot be undone.",
    removeCopy:
      "Only this one is deleted. The checklist keeps repeating until you stop it.",
    removeFirst:
      "It is the first of its series, so BlueDeck also stops handing out new ones.",
    removeConfirm: "Delete",
    keep: "Keep",
    removed: "Checklist deleted.",
    stopTitle: "Stop repeating?",
    stopText:
      "BlueDeck does not hand out new copies any more. The ones that are open now stay.",
    stopConfirm: "Stop repeating",
    stopped: "This checklist no longer repeats.",
  },
  tr: {
    back: "Kontrol listeleri",
    goneTitle: "Bu liste artık yok",
    goneText: "Silinmiş ya da 6 aylık saklama süresi dolmuş.",
    toList: "Tüm listeleri göster",
    who: "Kim yapacak",
    doneBy: "Kim yaptı",
    due: "Son gün",
    noDue: "Tarih yok",
    change: "Değiştir",
    repeats: "Tekrar",
    stop: "Durdur",
    sent: "Gönderildi",
    completed: "Tamamlandı",
    noteTitle: "Notunuz",
    returnedTitle: "Tamamlanması için geri gönderildi",
    tasks: "Görevler",
    useAgain: "Yeniden kullan",
    pdf: "PDF kaydet",
    pdfFailed: "PDF oluşturulamadı. Lütfen tekrar deneyin.",
    redo: "Yeniden yapılmasını iste",
    remove: "Listeyi sil",
    removeTitle: "Bu liste silinsin mi?",
    removeText:
      "Liste ve fotoğrafları sizden ve mürettebattan silinir. Bu işlem geri alınamaz.",
    removeCopy:
      "Yalnızca bu liste silinir. Siz durdurana kadar tekrar etmeye devam eder.",
    removeFirst:
      "Bu, serinin ilk listesi; silinirse BlueDeck yeni liste de vermez.",
    removeConfirm: "Sil",
    keep: "Kalsın",
    removed: "Liste silindi.",
    stopTitle: "Tekrar durdurulsun mu?",
    stopText: "BlueDeck artık yeni liste vermez. Şu anda açık olanlar kalır.",
    stopConfirm: "Tekrarı durdur",
    stopped: "Bu liste artık tekrar etmiyor.",
  },
} as const;

export function ChecklistPage() {
  const params = useParams();
  const yachtId = String(params?.id || "");
  const checklistId = String(params?.checklistId || "");
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const base = `/yachts/${yachtId}/checklists`;
  const path = `/api/yachts/${yachtId}/checklists/${checklistId}`;
  const { data, error, reload } = useMemberData<{ checklist: ChecklistRecord }>(
    path,
    { refreshSeconds: 30 },
  );
  const [dialog, setDialog] = useState<"due" | "redo" | null>(null);
  const [busy, setBusy] = useState<"pdf" | "delete" | "stop" | null>(null);

  if (!data || error?.code === "checklist_not_found") {
    return (
      <Page width="narrow" busy={!error}>
        {!error ? (
          <Loading />
        ) : error.code === "checklist_not_found" ? (
          <EmptyState
            icon={ClipboardList}
            level={1}
            title={c.goneTitle}
            action={
              <ButtonLink tone="primary" href={base}>
                {c.toList}
              </ButtonLink>
            }
          >
            {c.goneText}
          </EmptyState>
        ) : (
          <YachtProblem error={error} onRetry={() => void reload()} />
        )}
      </Page>
    );
  }

  const { checklist } = data;
  const open = !checklist.completed;
  const fixedDate = checklist.repeating || checklist.repeatedCopy;
  const changed = () => refreshMemberData(`/api/yachts/${yachtId}`);

  async function run(
    action: "delete" | "stop",
    request: () => Promise<unknown>,
    done: string,
  ) {
    setBusy(action);
    try {
      await request();
      notify.success(done);
      return true;
    } catch (failure) {
      notify.error(
        checklistProblem(
          failure instanceof MemberApiError ? failure.code : "",
          language,
        ),
      );
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    const confirmed = await confirmAction({
      title: c.removeTitle,
      message: [
        c.removeText,
        !checklist.repeating
          ? ""
          : checklist.repeatedCopy
            ? c.removeCopy
            : c.removeFirst,
      ]
        .filter(Boolean)
        .join(" "),
      confirmLabel: c.removeConfirm,
      cancelLabel: c.keep,
    });
    if (!confirmed) return;
    if (
      await run(
        "delete",
        () => memberApi(path, { method: "DELETE" }),
        c.removed,
      )
    ) {
      router.replace(base);
      changed();
    }
  }

  async function stopRepeating() {
    const confirmed = await confirmAction({
      title: c.stopTitle,
      message: c.stopText,
      confirmLabel: c.stopConfirm,
      tone: "default",
    });
    if (!confirmed) return;
    if (
      await run(
        "stop",
        () =>
          memberApi(path, {
            method: "PATCH",
            body: { action: "stop_repeating" },
          }),
        c.stopped,
      )
    ) {
      changed();
    }
  }

  async function savePdf() {
    setBusy("pdf");
    try {
      // Loaded again, because a photo link only works for a while.
      const [fresh, { downloadChecklistsPdf }] = await Promise.all([
        memberApi<{ checklist: ChecklistRecord }>(path),
        import("../../../../../lib/checklistPdf"),
      ]);
      await downloadChecklistsPdf([fresh.checklist], language);
    } catch (error) {
      if (!offerReload(error)) notify.error(c.pdfFailed);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Page width="narrow">
      <PageHeader
        title={checklist.title}
        back={{ href: base, label: c.back }}
      />
      <Stack>
        {open && checklist.returnedAt ? (
          <Note tone="warning" title={c.returnedTitle}>
            {checklist.returnedNote}
          </Note>
        ) : null}
        <Card>
          <CardBody>
            <ChecklistProgress checklist={checklist} />
            <Facts
              items={[
                {
                  label: open ? c.who : c.doneBy,
                  value: checklist.assigneeName,
                },
                open
                  ? {
                      label: c.due,
                      value: (
                        <ActionRow>
                          {checklist.dueDate ? (
                            <DuePill checklist={checklist} />
                          ) : (
                            c.noDue
                          )}
                          {fixedDate ? null : (
                            <TextButton onClick={() => setDialog("due")}>
                              {c.change}
                            </TextButton>
                          )}
                        </ActionRow>
                      ),
                    }
                  : null,
                checklist.repeating
                  ? {
                      label: c.repeats,
                      value: (
                        <ActionRow>
                          {repeatLabel(checklist.frequency, language)}
                          <TextButton
                            disabled={busy === "stop"}
                            onClick={() => void stopRepeating()}
                          >
                            {c.stop}
                          </TextButton>
                        </ActionRow>
                      ),
                    }
                  : null,
                {
                  label: c.sent,
                  value: formatMoment(checklist.createdAt, language),
                },
                {
                  label: c.completed,
                  value: formatMoment(checklist.completedAt, language),
                },
                { label: c.noteTitle, value: checklist.captainNote },
              ]}
            />
          </CardBody>
        </Card>
        <Card title={c.tasks}>
          <TaskList>
            {checklist.tasks.map((task) => (
              <TaskResult key={task.id} task={task} />
            ))}
          </TaskList>
        </Card>
        <ActionRow>
          <ButtonLink icon={Copy} href={`${base}/new?from=${checklist.id}`}>
            {c.useAgain}
          </ButtonLink>
          {open ? null : (
            <Button icon={RotateCcw} onClick={() => setDialog("redo")}>
              {c.redo}
            </Button>
          )}
          <Button
            tone="quiet"
            icon={Download}
            pending={busy === "pdf"}
            onClick={() => void savePdf()}
          >
            {c.pdf}
          </Button>
          {open ? (
            <Button
              tone="danger"
              icon={Trash2}
              pending={busy === "delete"}
              onClick={() => void remove()}
            >
              {c.remove}
            </Button>
          ) : null}
        </ActionRow>
      </Stack>
      {dialog === "due" ? (
        <DueDateDialog
          path={path}
          checklist={checklist}
          onClose={() => setDialog(null)}
          onChanged={changed}
        />
      ) : null}
      {dialog === "redo" ? (
        <RedoDialog
          path={path}
          checklist={checklist}
          onClose={() => setDialog(null)}
          onChanged={changed}
        />
      ) : null}
    </Page>
  );
}
