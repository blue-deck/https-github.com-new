"use client";

import { useId } from "react";
import { Check, Loader2 } from "lucide-react";
import { useLanguage } from "../../../components/LanguageProvider";

type Props = {
  task: { task_text: string; completed: boolean };
  /** When the task was finished, in words. */
  doneAt?: string;
  pending: boolean;
  disabled: boolean;
  error: boolean;
  onToggle: () => void;
};

export function TaskCompletionControl({
  task,
  doneAt,
  pending,
  disabled,
  error,
  onToggle,
}: Props) {
  const { language } = useLanguage();
  const id = useId();
  const action = pending
    ? language === "tr" ? "Kaydediliyor" : "Saving"
    : task.completed
      ? language === "tr" ? "Tamamlandı" : "Completed"
      : language === "tr" ? "Tamamla" : "Mark complete";

  return (
    <div data-i18n-ignore>
      <div className="flex min-w-0 items-start justify-between gap-3 sm:gap-4">
        <div className="min-w-0 flex-1 pt-3">
          <p
            id={`${id}-task`}
            className={`text-[15px] font-semibold leading-6 [overflow-wrap:anywhere] ${task.completed ? "text-[var(--bluedeck-muted)] line-through" : "text-[var(--bluedeck-ink)]"}`}
          >
            {task.task_text}
          </p>
          {doneAt ? (
            <p className="mt-0.5 text-[13px] leading-5 text-[var(--bluedeck-muted)]">
              {doneAt}
            </p>
          ) : null}
        </div>
        <div className="flex w-20 shrink-0 flex-col items-end gap-1.5">
          <button
            type="button"
            role="checkbox"
            aria-checked={task.completed}
            aria-labelledby={`${id}-action ${id}-task`}
            aria-describedby={error ? `${id}-error` : undefined}
            aria-busy={pending}
            disabled={disabled || pending}
            onClick={onToggle}
            className={`group flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--bluedeck-focus)] focus-visible:ring-offset-4 disabled:cursor-default ${task.completed ? "border-[#0b7f73] bg-[#0b7f73] text-white enabled:hover:bg-[#096a60]" : "border-[var(--bluedeck-outline)] bg-white text-[var(--bluedeck-action)] enabled:hover:bg-[var(--bluedeck-outline-tint)] disabled:border-[#c5d3de]"}`}
          >
            {pending ? <Loader2 aria-hidden className="h-6 w-6 animate-spin" /> : <Check aria-hidden strokeWidth={3} className={`h-6 w-6 ${task.completed ? "" : "opacity-25 group-hover:group-enabled:opacity-70"}`} />}
          </button>
          <span id={`${id}-action`} aria-live="polite" className={`w-full text-right text-[11px] font-semibold leading-4 ${task.completed ? "text-[#0b7f73]" : "text-[var(--bluedeck-action)]"}`}>
            {action}
          </span>
        </div>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-3 text-sm font-medium text-[var(--bluedeck-danger-ink)]">
          {language === "tr" ? "Kaydedilemedi. Tekrar denemek için kutuya basın." : "Couldn’t save. Select the checkbox to try again."}
        </p>
      )}
    </div>
  );
}
