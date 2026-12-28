"use client";

import { ImagePlus, LoaderCircle, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import styles from "../../../../../components/checklists/checklists.module.css";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { Button } from "../../../../../components/ui/Button";
import { usePhotoPicker } from "../../../../../components/ui/usePhotoPicker";
import {
  maximumChecklistTaskLength,
  maximumChecklistTasks,
} from "../../../../../lib/checklists";
import { checklistTaskIdeas } from "../../../../../lib/checklistTaskIdeas";
import { notify } from "../../../../../lib/feedback";

export type DraftTask = { id: string; text: string; photo: File | null };

const copy = {
  en: {
    label: "Tasks",
    placeholder: "e.g. Rinse and chamois the aft deck",
    add: "Add",
    task: (n: number) => `Task ${n}`,
    addPhoto: (task: string) => `Add a reference photo: ${task}`,
    removePhoto: (task: string) => `Remove the photo: ${task}`,
    remove: (task: string) => `Remove: ${task}`,
    hint: "Press Enter after each task. You can also paste a whole list.",
    limit: "A checklist can have up to 200 tasks.",
    suggestions: "Suggestions",
  },
  tr: {
    label: "Görevler",
    placeholder: "Örn. Kıç güverteyi yıka ve kurula",
    add: "Ekle",
    task: (n: number) => `${n}. görev`,
    addPhoto: (task: string) => `Örnek fotoğraf ekle: ${task}`,
    removePhoto: (task: string) => `Fotoğrafı kaldır: ${task}`,
    remove: (task: string) => `Kaldır: ${task}`,
    hint: "Her görevden sonra Enter’a basın. Bütün bir listeyi de yapıştırabilirsiniz.",
    limit: "Bir listede en fazla 200 görev olabilir.",
    suggestions: "Öneriler",
  },
} as const;

export function newDraftTask(text: string, photo: File | null = null) {
  return {
    id: crypto.randomUUID(),
    text: text.trim().slice(0, maximumChecklistTaskLength),
    photo,
  };
}

/** Writes the tasks of a checklist one below the other, like a note. */
export function DraftTasks({
  tasks,
  typed,
  category,
  disabled,
  error,
  onChange,
  onType,
  onPreparing,
}: {
  tasks: DraftTask[];
  /** The task that is being written and not added yet. */
  typed: string;
  category: string;
  disabled: boolean;
  error: string;
  onChange: (update: (tasks: DraftTask[]) => DraftTask[]) => void;
  onType: (text: string) => void;
  /** A photo is being made ready; the form must not be sent without it. */
  onPreparing: (started: boolean) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestions = checklistTaskIdeas(typed, category, language);

  function add(text: string) {
    const lines = text
      .split(/\r?\n/)
      // Pasted lists often bring their own numbers, bullets and boxes.
      .map((line) => line.replace(/^\s*(?:[-*•–☐✓]|\d{1,3}[.)])\s+/, "").trim())
      .filter(Boolean);
    if (!lines.length) return;
    const room = maximumChecklistTasks - tasks.length;
    if (lines.length > room) notify.error(c.limit);
    const added = lines.slice(0, room).map((line) => newDraftTask(line));
    onChange((current) => [...current, ...added]);
    onType("");
    inputRef.current?.focus();
  }

  function change(taskId: string, update: Partial<DraftTask>) {
    onChange((current) =>
      current.map((task) =>
        task.id === taskId ? { ...task, ...update } : task,
      ),
    );
  }

  return (
    <div>
      <label htmlFor={id} className={styles.tasksLabel}>
        {c.label}
      </label>
      {tasks.length ? (
        <ol className={styles.draftTasks}>
          {tasks.map((task, index) => (
            <li key={task.id} className={styles.draftTask}>
              <span className={styles.draftNumber} aria-hidden>
                {index + 1}
              </span>
              <textarea
                rows={1}
                value={task.text}
                disabled={disabled}
                maxLength={maximumChecklistTaskLength}
                aria-label={c.task(index + 1)}
                onChange={(event) =>
                  change(task.id, {
                    text: event.target.value.replace(/\n/g, " "),
                  })
                }
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  inputRef.current?.focus();
                }}
                onBlur={(event) => {
                  if (event.target.value.trim()) return;
                  onChange((current) =>
                    current.filter((item) => item.id !== task.id),
                  );
                }}
              />
              <TaskPhotoButton
                task={task}
                disabled={disabled}
                onChange={(photo) => change(task.id, { photo })}
                onPreparing={onPreparing}
              />
              <button
                type="button"
                className={styles.iconButton}
                disabled={disabled}
                aria-label={c.remove(task.text)}
                onClick={() =>
                  onChange((current) =>
                    current.filter((item) => item.id !== task.id),
                  )
                }
              >
                <Trash2 size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      <div className={styles.addTask}>
        <input
          ref={inputRef}
          id={id}
          value={typed}
          disabled={disabled}
          maxLength={maximumChecklistTaskLength}
          placeholder={c.placeholder}
          autoComplete="off"
          enterKeyHint="next"
          aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onType(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            add(typed);
          }}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text");
            if (!/\n/.test(text.trim())) return;
            event.preventDefault();
            add(`${typed}${text}`);
          }}
        />
        <Button disabled={disabled || !typed.trim()} onClick={() => add(typed)}>
          {c.add}
        </Button>
      </div>
      {suggestions.length ? (
        <div
          className={styles.suggestions}
          role="group"
          aria-label={c.suggestions}
        >
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className={styles.suggestion}
              disabled={disabled}
              onClick={() => add(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
      <p id={`${id}-hint`} className={styles.tasksHint}>
        {c.hint}
      </p>
      {error ? (
        <p id={`${id}-error`} className={styles.tasksError}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function TaskPhotoButton({
  task,
  disabled,
  onChange,
  onPreparing,
}: {
  task: DraftTask;
  disabled: boolean;
  onChange: (photo: File | null) => void;
  onPreparing: (started: boolean) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const picker = usePhotoPicker(onChange, onPreparing);
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (!task.photo) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(task.photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [task.photo]);

  return (
    <>
      {picker.input}
      <button
        type="button"
        className={styles.iconButton}
        disabled={disabled || picker.preparing}
        aria-busy={picker.preparing || undefined}
        aria-label={preview ? c.removePhoto(task.text) : c.addPhoto(task.text)}
        onClick={() => {
          if (preview) onChange(null);
          else picker.open();
        }}
      >
        {picker.preparing ? (
          <LoaderCircle size={19} className={styles.preparing} aria-hidden />
        ) : preview ? (
          <span className={styles.draftPhoto}>
            <img src={preview} alt="" />
            <X size={14} aria-hidden />
          </span>
        ) : (
          <ImagePlus size={19} aria-hidden />
        )}
      </button>
    </>
  );
}
