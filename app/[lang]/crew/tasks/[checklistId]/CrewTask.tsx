"use client";

import { Camera } from "lucide-react";
import { useState } from "react";
import { TaskPhotos } from "../../../../components/checklists/ChecklistParts";
import styles from "../../../../components/checklists/checklists.module.css";
import { useLanguage } from "../../../../components/LanguageProvider";
import { TextButton } from "../../../../components/ui/Button";
import { usePhotoPicker } from "../../../../components/ui/usePhotoPicker";
import type { ChecklistTaskRecord } from "../../../../lib/checklists";
import { formatMoment } from "../../../../lib/dates";
import { TaskCompletionControl } from "../TaskCompletionControl";

const copy = {
  en: {
    add: "Add photo",
    replace: "Replace photo",
    saving: "Saving photo…",
    failed: "The photo could not be saved. Please try again.",
  },
  tr: {
    add: "Fotoğraf ekle",
    replace: "Fotoğrafı değiştir",
    saving: "Fotoğraf kaydediliyor…",
    failed: "Fotoğraf kaydedilemedi. Lütfen tekrar deneyin.",
  },
} as const;

type SaveState = "idle" | "saving" | "failed";

function follow(work: Promise<void>, show: (state: SaveState) => void) {
  show("saving");
  work.then(
    () => show("idle"),
    () => show("failed"),
  );
}

/** A task as the crew member does it: tick it off and show the result. */
export function CrewTask({
  task,
  open,
  proofOpen,
  onToggle,
  onProof,
}: {
  task: ChecklistTaskRecord;
  /** The checklist still waits for its tasks. */
  open: boolean;
  /** The proof photo can still be added or replaced. */
  proofOpen: boolean;
  onToggle: () => Promise<void>;
  onProof: (photo: File) => Promise<void>;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [state, setState] = useState<SaveState>("idle");
  const [photoState, setPhotoState] = useState<SaveState>("idle");
  const picker = usePhotoPicker((photo) =>
    follow(onProof(photo), setPhotoState),
  );
  const photoBusy = picker.preparing || photoState === "saving";

  return (
    <li>
      <TaskCompletionControl
        task={{ task_text: task.text, completed: task.completed }}
        doneAt={formatMoment(task.completedAt, language)}
        pending={state === "saving"}
        disabled={!open}
        error={state === "failed"}
        onToggle={() => follow(onToggle(), setState)}
      />
      <TaskPhotos task={task} />
      {proofOpen ? (
        <div className={styles.taskProof}>
          {picker.input}
          <TextButton icon={Camera} disabled={photoBusy} onClick={picker.open}>
            {photoBusy ? c.saving : task.afterPhotoPath ? c.replace : c.add}
          </TextButton>
          {photoState === "failed" ? (
            <p role="alert" className={styles.taskProblem}>
              {c.failed}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
