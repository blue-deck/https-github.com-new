"use client";

import { useState } from "react";
import styles from "../../../../../components/checklists/checklists.module.css";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { Button } from "../../../../../components/ui/Button";
import { Dialog } from "../../../../../components/ui/Dialog";
import { Field, Fields, FormError } from "../../../../../components/ui/Form";
import {
  localDay,
  maximumReturnNoteLength,
  type ChecklistRecord,
} from "../../../../../lib/checklists";
import { notify } from "../../../../../lib/feedback";
import { memberApi, MemberApiError } from "../../../../../lib/memberApi";
import { checklistProblem } from "../checklistTexts";

const copy = {
  en: {
    dueTitle: "Due date",
    due: "Has to be ready by",
    dueHint: "Leave it empty for a checklist without a date.",
    dueSaved: "Due date saved.",
    save: "Save",
    cancel: "Cancel",
    redoTitle: "What has to be done again?",
    redoText: (name: string) =>
      `${name} finds the checklist under My tasks again. Everything you do not choose stays done.`,
    redoNote: "What is missing?",
    redoNotePlaceholder: "e.g. The photo does not show the port side",
    redo: "Send back",
    redoDone: "Checklist sent back.",
    crew: "The crew member",
  },
  tr: {
    dueTitle: "Son gün",
    due: "Ne zamana kadar bitmeli?",
    dueHint: "Tarihsiz bir liste için boş bırakın.",
    dueSaved: "Son gün kaydedildi.",
    save: "Kaydet",
    cancel: "Vazgeç",
    redoTitle: "Ne yeniden yapılmalı?",
    redoText: (name: string) =>
      `${name} listeyi Görevlerim sayfasında yeniden görür. Seçmedikleriniz yapıldı olarak kalır.`,
    redoNote: "Eksik olan ne?",
    redoNotePlaceholder: "Örn. Fotoğrafta iskele tarafı görünmüyor",
    redo: "Geri gönder",
    redoDone: "Liste geri gönderildi.",
    crew: "Mürettebat",
  },
} as const;

type DialogProps = {
  path: string;
  checklist: ChecklistRecord;
  onClose: () => void;
  onChanged: () => void;
};

export function DueDateDialog({
  path,
  checklist,
  onClose,
  onChanged,
}: DialogProps) {
  const { language } = useLanguage();
  const c = copy[language];
  const [dueDate, setDueDate] = useState(checklist.dueDate || "");
  const { saving, problem, save } = useSave(onChanged, onClose);
  return (
    <Dialog
      size="small"
      title={c.dueTitle}
      busy={saving}
      onClose={onClose}
      onSubmit={() =>
        void save(
          () =>
            memberApi(path, {
              method: "PATCH",
              body: { action: "set_due_date", dueDate: dueDate || null },
            }),
          c.dueSaved,
        )
      }
      footer={
        <>
          <Button tone="quiet" onClick={onClose} disabled={saving}>
            {c.cancel}
          </Button>
          <Button type="submit" tone="primary" pending={saving}>
            {c.save}
          </Button>
        </>
      }
    >
      <Fields>
        <Field label={c.due} hint={c.dueHint}>
          {(control) => (
            <input
              {...control}
              type="date"
              value={dueDate}
              min={localDay()}
              disabled={saving}
              onChange={(event) => setDueDate(event.target.value)}
            />
          )}
        </Field>
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}

export function RedoDialog({
  path,
  checklist,
  onClose,
  onChanged,
}: DialogProps) {
  const { language } = useLanguage();
  const c = copy[language];
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState("");
  const { saving, problem, save } = useSave(onChanged, onClose);
  return (
    <Dialog
      title={c.redoTitle}
      description={c.redoText(checklist.assigneeName || c.crew)}
      busy={saving}
      onClose={onClose}
      onSubmit={() =>
        void save(
          () =>
            memberApi(path, {
              method: "PATCH",
              body: { action: "send_back", taskIds: [...chosen], note },
            }),
          c.redoDone,
        )
      }
      footer={
        <>
          <Button tone="quiet" onClick={onClose} disabled={saving}>
            {c.cancel}
          </Button>
          <Button
            type="submit"
            tone="primary"
            pending={saving}
            disabled={!chosen.size}
          >
            {c.redo}
          </Button>
        </>
      }
    >
      <Fields>
        <div role="group" aria-label={c.redoTitle}>
          {checklist.tasks.map((task) => (
            <label key={task.id} className={styles.redoTask}>
              <input
                type="checkbox"
                checked={chosen.has(task.id)}
                disabled={saving}
                onChange={(event) => {
                  const next = new Set(chosen);
                  if (event.target.checked) next.add(task.id);
                  else next.delete(task.id);
                  setChosen(next);
                }}
              />
              <span>{task.text}</span>
            </label>
          ))}
        </div>
        <Field label={c.redoNote} optional>
          {(control) => (
            <textarea
              {...control}
              rows={2}
              value={note}
              disabled={saving}
              maxLength={maximumReturnNoteLength}
              placeholder={c.redoNotePlaceholder}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}

function useSave(onChanged: () => void, onClose: () => void) {
  const { language } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  async function save(request: () => Promise<unknown>, done: string) {
    setProblem("");
    setSaving(true);
    try {
      await request();
      onChanged();
      notify.success(done);
      onClose();
    } catch (error) {
      setProblem(
        checklistProblem(
          error instanceof MemberApiError ? error.code : "",
          language,
        ),
      );
      setSaving(false);
    }
  }

  return { saving, problem, save };
}
