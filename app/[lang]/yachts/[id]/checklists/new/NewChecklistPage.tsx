"use client";

import { Users } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { repeatLabel } from "../../../../../components/checklists/ChecklistParts";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { Button, ButtonLink } from "../../../../../components/ui/Button";
import { Card, CardBody } from "../../../../../components/ui/Card";
import {
  Field,
  FieldGroup,
  FieldPair,
  Fields,
  FormActions,
  FormError,
  Segments,
} from "../../../../../components/ui/Form";
import { Page, PageHeader } from "../../../../../components/ui/Page";
import { EmptyState, Loading } from "../../../../../components/ui/State";
import {
  checklistFrequencyValues,
  firstDueDay,
  localDay,
  maximumChecklistNoteLength,
  maximumChecklistTitleLength,
  type ChecklistFrequency,
  type ChecklistRecord,
} from "../../../../../lib/checklists";
import { formatDay } from "../../../../../lib/dates";
import { notify } from "../../../../../lib/feedback";
import {
  memberApi,
  MemberApiError,
  refreshMemberData,
  useMemberData,
} from "../../../../../lib/memberApi";
import { createSafeStoragePath } from "../../../../../lib/storage";
import { FileUploadError, useStoredFiles } from "../../../../../lib/storedFiles";
import { useUnsavedChangesGuard } from "../../../../../lib/useUnsavedChangesGuard";
import type {
  YachtCrewMember,
  YachtCrewOverview,
} from "../../../../../lib/yachtCrew";
import { positionLabel, workAreaLabel } from "../../../../../lib/yachtLabels";
import { checklistTaskCategories } from "../../../../../lib/yachtOperations";
import { YachtProblem } from "../../YachtProblem";
import { checklistProblem } from "../checklistTexts";
import { DraftTasks, newDraftTask, type DraftTask } from "./DraftTasks";

const copy = {
  en: {
    title: "New checklist",
    back: "Checklists",
    who: "Who does it?",
    choose: "Select",
    area: "Kind of work",
    name: "Name",
    namePlaceholder: "e.g. Morning deck check",
    defaultName: (area: string) => `${area} checklist`,
    often: "How often?",
    due: "Due date",
    repeats: (day: string, frequency: ChecklistFrequency) =>
      `The first one is due on ${day}. After that BlueDeck hands out a new one ${
        {
          daily: "every day",
          weekly: "every week",
          monthly: "every month",
          "one-time": "",
        }[frequency]
      }.`,
    note: "Note for the crew",
    notePlaceholder: "Anything they should know before they start",
    cancel: "Cancel",
    send: "Send checklist",
    sent: (name: string) => `Checklist sent. ${name} finds it under My tasks.`,
    whoMissing: "Choose who does it.",
    tasksMissing: "Add at least one task.",
    photoFailed:
      "A photo could not be uploaded, so nothing was sent. Please try again.",
    storageFull:
      "There is no room for more photos on this yacht. Send the checklist without photos, or delete an open checklist first.",
    photosNotCopied: "Some reference photos could not be copied.",
    nobodyTitle: "Invite your crew first",
    nobodyText:
      "A checklist is always for somebody on board. As soon as your crew has accepted the invitation, you can start.",
    toCrew: "Go to crew",
    leaveTitle: "Leave without sending?",
    leaveText: "The checklist you are writing will be lost.",
    leave: "Leave",
    stay: "Keep writing",
  },
  tr: {
    title: "Yeni kontrol listesi",
    back: "Kontrol listeleri",
    who: "Kim yapacak?",
    choose: "Seçin",
    area: "İş alanı",
    name: "Listenin adı",
    namePlaceholder: "Örn. Sabah güverte kontrolü",
    defaultName: (area: string) => `${area} kontrol listesi`,
    often: "Ne sıklıkla?",
    due: "Son gün",
    repeats: (day: string, frequency: ChecklistFrequency) =>
      `İlk listenin son günü ${day}. Sonra BlueDeck ${
        {
          daily: "her gün",
          weekly: "her hafta",
          monthly: "her ay",
          "one-time": "",
        }[frequency]
      } yenisini verir.`,
    note: "Ekibe not",
    notePlaceholder: "Başlamadan önce bilmeleri gereken bir şey",
    cancel: "Vazgeç",
    send: "Listeyi gönder",
    sent: (name: string) =>
      `Liste gönderildi. ${name} listeyi Görevlerim sayfasında görür.`,
    whoMissing: "Kimin yapacağını seçin.",
    tasksMissing: "En az bir görev ekleyin.",
    photoFailed:
      "Bir fotoğraf yüklenemediği için liste gönderilmedi. Lütfen tekrar deneyin.",
    storageFull:
      "Bu yatta yeni fotoğraf için yer kalmadı. Listeyi fotoğrafsız gönderin ya da önce açık bir listeyi silin.",
    photosNotCopied: "Bazı örnek fotoğraflar kopyalanamadı.",
    nobodyTitle: "Önce ekibinizi davet edin",
    nobodyText:
      "Kontrol listesi her zaman yattaki birine verilir. Ekibiniz daveti kabul eder etmez başlayabilirsiniz.",
    toCrew: "Mürettebata git",
    leaveTitle: "Göndermeden çıkılsın mı?",
    leaveText: "Yazmakta olduğunuz liste kaybolur.",
    leave: "Çık",
    stay: "Yazmaya devam et",
  },
} as const;

const areaOfDepartment: Record<string, string> = {
  Command: "deck",
  Deck: "deck",
  Engineering: "engineering",
  Interior: "interior",
  Purser: "interior",
  Galley: "galley",
  Guest: "guest",
  Toys: "guest",
  Safety: "safety",
  Security: "safety",
  Medical: "safety",
};

type Draft = {
  title: string;
  area: string;
  assigneeId: string;
  tasks: DraftTask[];
  note: string;
};

export function NewChecklistPage() {
  const yachtId = String(useParams()?.id || "");
  const from = useSearchParams().get("from");
  const { language } = useLanguage();
  const c = copy[language];
  const crew = useMemberData<YachtCrewOverview>(`/api/yachts/${yachtId}/crew`);
  const source = useMemberData<{ checklist: ChecklistRecord }>(
    from
      ? `/api/yachts/${yachtId}/checklists/${encodeURIComponent(from)}`
      : null,
  );
  const [draft, setDraft] = useState<Draft | null>(null);
  const base = `/yachts/${yachtId}/checklists`;
  const checklist = source.data?.checklist;
  const members = crew.data?.members;
  const ready = Boolean(members) && (!from || checklist || source.error);

  // The form opens once, with everything a used checklist brings along.
  useEffect(() => {
    if (!ready || draft || !members) return;
    let current = true;
    void startDraft(checklist, members).then((started) => {
      if (!current) return;
      if (started.missingPhotos) notify.error(c.photosNotCopied);
      setDraft(started.draft);
    });
    return () => {
      current = false;
    };
  }, [c, checklist, draft, members, ready]);

  if (crew.error && !crew.data) {
    return (
      <Page width="narrow">
        <YachtProblem error={crew.error} onRetry={() => void crew.reload()} />
      </Page>
    );
  }

  return (
    <Page width="narrow" busy={!draft}>
      <PageHeader title={c.title} back={{ href: base, label: c.back }} />
      {members && !members.length ? (
        <EmptyState
          icon={Users}
          title={c.nobodyTitle}
          action={
            <ButtonLink tone="primary" href={`/yachts/${yachtId}/crew`}>
              {c.toCrew}
            </ButtonLink>
          }
        >
          {c.nobodyText}
        </EmptyState>
      ) : draft && members ? (
        <ChecklistForm yachtId={yachtId} members={members} start={draft} />
      ) : (
        <Loading />
      )}
    </Page>
  );
}

/** An empty form, or the contents of a checklist that is used again. */
async function startDraft(
  checklist: ChecklistRecord | undefined,
  members: readonly YachtCrewMember[],
): Promise<{ draft: Draft; missingPhotos: boolean }> {
  const only = members.length === 1 ? members[0] : null;
  if (!checklist) {
    return {
      missingPhotos: false,
      draft: {
        title: "",
        area: only ? areaFor(only) : "",
        assigneeId: only?.crewProfileId || "",
        tasks: [],
        note: "",
      },
    };
  }

  // The new checklist gets photos of its own, so each one can be deleted
  // without taking the photos of the other.
  let missingPhotos = false;
  const tasks = await Promise.all(
    checklist.tasks.map(async (task) => {
      if (!task.beforePhoto) return newDraftTask(task.text);
      try {
        const response = await fetch(task.beforePhoto);
        if (!response.ok) throw new Error("Photo not available");
        const photo = await response.blob();
        return newDraftTask(
          task.text,
          new File([photo], "reference", { type: photo.type }),
        );
      } catch {
        missingPhotos = true;
        return newDraftTask(task.text);
      }
    }),
  );
  return {
    missingPhotos,
    draft: {
      title: checklist.title,
      area:
        checklistTaskCategories.find((item) => item.type === checklist.type)
          ?.id ||
        areaOfDepartment[checklist.department] ||
        "",
      assigneeId: members.some(
        (member) => member.crewProfileId === checklist.assigneeId,
      )
        ? checklist.assigneeId
        : only?.crewProfileId || "",
      tasks,
      note: checklist.captainNote,
    },
  };
}

function areaFor(member: YachtCrewMember) {
  return areaOfDepartment[member.department] || "deck";
}

function ChecklistForm({
  yachtId,
  members,
  start,
}: {
  yachtId: string;
  members: YachtCrewMember[];
  start: Draft;
}) {
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const base = `/yachts/${yachtId}/checklists`;
  const [draft, setDraft] = useState(start);
  const [typed, setTyped] = useState("");
  const [frequency, setFrequency] = useState<ChecklistFrequency>("one-time");
  const [dueDate, setDueDate] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [missing, setMissing] = useState({ who: false, tasks: false });
  const [problem, setProblem] = useState("");
  // Photos that are still being made ready to be sent.
  const [preparing, setPreparing] = useState(0);
  const photoFiles = useStoredFiles("task-photos");
  const firstDue =
    frequency === "one-time" ? dueDate || null : firstDueDay(frequency);
  const dirty =
    !sent &&
    (draft !== start || Boolean(typed.trim()) || start.tasks.length > 0);

  useUnsavedChangesGuard(dirty, {
    title: c.leaveTitle,
    message: c.leaveText,
    confirmLabel: c.leave,
    cancelLabel: c.stay,
  });

  const update = (change: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...change }));

  async function send() {
    // A task that was typed but not added is part of the checklist as well.
    const tasks = [
      ...draft.tasks.filter((task) => task.text.trim()),
      ...(typed.trim() ? [newDraftTask(typed)] : []),
    ];
    setMissing({ who: !draft.assigneeId, tasks: !tasks.length });
    setProblem("");
    if (!draft.assigneeId || !tasks.length || preparing) return;

    setSending(true);
    // Every attempt sends the same tasks, so that BlueDeck knows a checklist
    // again that it received before the connection broke.
    update({ tasks });
    setTyped("");
    try {
      const photos = new Map<string, string>();
      for (const { id, photo } of tasks) {
        if (!photo) continue;
        const path = createSafeStoragePath(
          `${yachtId}/manual-checklist/${id}`,
          photo,
          "before",
        );
        photos.set(id, await photoFiles.store(photo, path));
      }

      const area = draft.area || "deck";
      await photoFiles.send([...photos.values()], () =>
        memberApi(`/api/yachts/${yachtId}/checklists`, {
          method: "POST",
          body: {
            category: area,
            title:
              draft.title.trim() ||
              c.defaultName(workAreaLabel(area, language)),
            assigneeId: draft.assigneeId,
            frequency,
            dueDate: firstDue,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            note: draft.note.trim(),
            tasks: tasks.map((task) => ({
              id: task.id,
              text: task.text.trim(),
              beforePhotoPath: photos.get(task.id) || "",
            })),
          },
        }),
      );
      setSent(true);
      refreshMemberData(`/api/yachts/${yachtId}`);
      const name =
        members.find((member) => member.crewProfileId === draft.assigneeId)
          ?.name || "";
      notify.success(c.sent(name));
      router.replace(base);
    } catch (error) {
      setProblem(
        error instanceof FileUploadError
          ? c[error.full ? "storageFull" : "photoFailed"]
          : checklistProblem(
              error instanceof MemberApiError ? error.code : "",
              language,
            ),
      );
      setSending(false);
    }
  }

  return (
    <Card>
      <CardBody>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <Fields>
            <FieldPair>
              <Field label={c.who} error={missing.who ? c.whoMissing : ""}>
                {(control) => (
                  <select
                    {...control}
                    value={draft.assigneeId}
                    disabled={sending}
                    onChange={(event) => {
                      const member = members.find(
                        (item) => item.crewProfileId === event.target.value,
                      );
                      update({
                        assigneeId: event.target.value,
                        ...(member && !draft.tasks.length
                          ? { area: areaFor(member) }
                          : {}),
                      });
                    }}
                  >
                    <option value="" disabled>
                      {c.choose}
                    </option>
                    {members.map((member) => (
                      <option
                        key={member.membershipId}
                        value={member.crewProfileId}
                      >
                        {[member.name, positionLabel(member.position, language)]
                          .filter(Boolean)
                          .join(" · ")}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label={c.area}>
                {(control) => (
                  <select
                    {...control}
                    value={draft.area || "deck"}
                    disabled={sending}
                    onChange={(event) => update({ area: event.target.value })}
                  >
                    {checklistTaskCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {workAreaLabel(category.id, language)}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            </FieldPair>
            <Field label={c.name} optional>
              {(control) => (
                <input
                  {...control}
                  value={draft.title}
                  disabled={sending}
                  maxLength={maximumChecklistTitleLength}
                  placeholder={c.namePlaceholder}
                  autoComplete="off"
                  onChange={(event) => update({ title: event.target.value })}
                />
              )}
            </Field>
            <DraftTasks
              tasks={draft.tasks}
              typed={typed}
              category={draft.area || "deck"}
              disabled={sending}
              error={missing.tasks ? c.tasksMissing : ""}
              onType={setTyped}
              onPreparing={(started) =>
                setPreparing((count) => count + (started ? 1 : -1))
              }
              onChange={(change) =>
                setDraft((current) => ({
                  ...current,
                  tasks: change(current.tasks),
                }))
              }
            />
            <FieldGroup
              label={c.often}
              hint={
                frequency === "one-time"
                  ? null
                  : c.repeats(formatDay(firstDue, language), frequency)
              }
            >
              <Segments
                label={c.often}
                value={frequency}
                options={checklistFrequencyValues.map((value) => ({
                  value,
                  label: repeatLabel(value, language),
                }))}
                onChange={setFrequency}
              />
            </FieldGroup>
            {frequency === "one-time" ? (
              <Field label={c.due} optional>
                {(control) => (
                  <input
                    {...control}
                    type="date"
                    value={dueDate}
                    min={localDay()}
                    disabled={sending}
                    onChange={(event) => setDueDate(event.target.value)}
                  />
                )}
              </Field>
            ) : null}
            <Field label={c.note} optional>
              {(control) => (
                <textarea
                  {...control}
                  rows={3}
                  value={draft.note}
                  disabled={sending}
                  maxLength={maximumChecklistNoteLength}
                  placeholder={c.notePlaceholder}
                  onChange={(event) => update({ note: event.target.value })}
                />
              )}
            </Field>
            <FormError message={problem} />
            <FormActions>
              <ButtonLink tone="quiet" href={base}>
                {c.cancel}
              </ButtonLink>
              <Button
                type="submit"
                tone="primary"
                pending={sending}
                disabled={preparing > 0}
              >
                {c.send}
              </Button>
            </FormActions>
          </Fields>
        </form>
      </CardBody>
    </Card>
  );
}
