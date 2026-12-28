"use client";

import { ImageOff } from "lucide-react";
import { useState } from "react";
import {
  checklistDueState,
  type ChecklistDueState,
  type ChecklistFrequency,
  type ChecklistRecord,
  type ChecklistTaskRecord,
} from "../../lib/checklists";
import { formatShortDay } from "../../lib/dates";
import type { Language } from "../../lib/languages";
import { useLanguage } from "../LanguageProvider";
import { Pill, type Tone } from "../ui/Card";
import { Photo } from "../ui/Photo";
import { PhotoViewer } from "../ui/Photos";
import styles from "./checklists.module.css";

const repeats: Record<ChecklistFrequency, Record<Language, string>> = {
  "one-time": { en: "Once", tr: "Bir kez" },
  daily: { en: "Every day", tr: "Her gün" },
  weekly: { en: "Every week", tr: "Her hafta" },
  monthly: { en: "Every month", tr: "Her ay" },
};

export function repeatLabel(frequency: ChecklistFrequency, language: Language) {
  return repeats[frequency][language];
}

const dueTones: Record<ChecklistDueState, Tone> = {
  none: "neutral",
  later: "neutral",
  soon: "info",
  today: "warning",
  late: "danger",
};

export function dueLabel(
  checklist: Pick<ChecklistRecord, "completed" | "dueDate">,
  language: Language,
) {
  const state = checklistDueState(checklist);
  if (state === "none") return "";
  if (state === "today") return language === "tr" ? "Bugün" : "Today";
  const day = formatShortDay(checklist.dueDate, language);
  if (state === "late") {
    return language === "tr" ? `Gecikti · ${day}` : `Late · ${day}`;
  }
  return day;
}

/** When an open checklist has to be ready. */
export function DuePill({
  checklist,
}: {
  checklist: Pick<ChecklistRecord, "completed" | "dueDate">;
}) {
  const { language } = useLanguage();
  const label = dueLabel(checklist, language);
  return label ? (
    <Pill tone={dueTones[checklistDueState(checklist)]}>{label}</Pill>
  ) : null;
}

/** The reference and proof photo of a task; a tap shows them large. */
export function TaskPhotos({ task }: { task: ChecklistTaskRecord }) {
  const tr = useLanguage().language === "tr";
  const [open, setOpen] = useState<number | null>(null);
  const photos = [
    { link: task.beforePhoto, label: tr ? "Örnek fotoğraf" : "Reference" },
    { link: task.afterPhoto, label: tr ? "Kanıt fotoğrafı" : "Proof" },
  ].filter(({ link }) => link);
  if (!photos.length) return null;
  return (
    <div className={styles.photos}>
      {photos.map(({ link, label }, index) => (
        <button
          key={label}
          type="button"
          className={styles.photo}
          aria-label={`${label}: ${task.text}`}
          aria-haspopup="dialog"
          onClick={() => setOpen(index)}
        >
          <Photo link={link} lazy>
            <ImageOff aria-hidden />
          </Photo>
          <span>{label}</span>
        </button>
      ))}
      {open !== null ? (
        <PhotoViewer
          photos={photos}
          first={open}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}
