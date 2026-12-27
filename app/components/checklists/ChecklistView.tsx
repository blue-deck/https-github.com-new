"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import {
  checklistProgress,
  type ChecklistRecord,
  type ChecklistTaskRecord,
} from "../../lib/checklists";
import { formatMoment } from "../../lib/dates";
import { useLanguage } from "../LanguageProvider";
import { Progress } from "../ui/State";
import { TaskPhotos } from "./ChecklistParts";
import styles from "./checklists.module.css";

/** How far a checklist is, as a bar and in words. */
export function ChecklistProgress({
  checklist,
}: {
  checklist: Pick<ChecklistRecord, "tasks">;
}) {
  const { language } = useLanguage();
  const { done, total } = checklistProgress(checklist);
  const label =
    language === "tr"
      ? `${total} görevden ${done} tanesi yapıldı`
      : `${done} of ${total} tasks done`;
  return (
    <div className={styles.progressRow}>
      <span>{label}</span>
      <Progress done={done} total={total} label={label} />
    </div>
  );
}

export function TaskList({ children }: { children: ReactNode }) {
  return <ol className={styles.tasks}>{children}</ol>;
}

/** Who finished a task and when. */
export function taskMeta(task: ChecklistTaskRecord, language: "en" | "tr") {
  return task.completed
    ? [task.completedByName, formatMoment(task.completedAt, language)]
        .filter(Boolean)
        .join(" · ")
    : "";
}

/** A task as the captain sees it: its state, who did it, and the photos. */
export function TaskResult({ task }: { task: ChecklistTaskRecord }) {
  const { language } = useLanguage();
  const meta = taskMeta(task, language);
  return (
    <li>
      <div className={styles.task}>
        <span className={styles.mark} data-done={task.completed} aria-hidden>
          <Check size={16} strokeWidth={3} />
        </span>
        <div className={styles.taskBody}>
          <p className={styles.taskText}>
            {task.text}
            <span className={styles.srOnly}>
              {task.completed
                ? language === "tr"
                  ? " (yapıldı)"
                  : " (done)"
                : language === "tr"
                  ? " (henüz yapılmadı)"
                  : " (not done yet)"}
            </span>
          </p>
          {meta ? <p className={styles.taskMeta}>{meta}</p> : null}
          <TaskPhotos task={task} />
        </div>
      </div>
    </li>
  );
}
