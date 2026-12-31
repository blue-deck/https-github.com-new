"use client";

import { Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { formatMoment } from "../lib/dates";
import type { RecordWriter } from "../lib/yachtRecords";
import { useLanguage } from "./LanguageProvider";
import { Button } from "./ui/Button";
import { Facts, WrittenText } from "./ui/Card";
import { Dialog } from "./ui/Dialog";
import { Fields } from "./ui/Form";
import styles from "./ui/ui.module.css";

const copy = {
  en: {
    edit: "Edit",
    close: "Close",
    written: (by: string, at: string) => `Written by ${by}, ${at}`,
    changed: (by: string, at: string) => `last changed by ${by}, ${at}`,
    nobody: "a former member",
  },
  tr: {
    edit: "Düzenle",
    close: "Kapat",
    written: (by: string, at: string) => `Yazan: ${by}, ${at}`,
    changed: (by: string, at: string) => `son değiştiren: ${by}, ${at}`,
    nobody: "eski bir üye",
  },
} as const;

/** One entry to read: what it says, its photos, and who wrote it. */
export function RecordWindow({
  title,
  description,
  facts = [],
  text = "",
  writer,
  action,
  onEdit,
  onClose,
  children,
}: {
  title: string;
  description?: ReactNode;
  facts?: ReadonlyArray<{ label: string; value: ReactNode } | null>;
  text?: string;
  writer: RecordWriter;
  /** The most important thing to do with it, unless it is only to be read. */
  action?: ReactNode;
  onEdit: () => void;
  onClose: () => void;
  /** The photos, and whatever else belongs to it. */
  children?: ReactNode;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { createdBy, createdAt, changedBy, changedAt, mayEdit } = writer;
  const marks = [
    c.written(createdBy || c.nobody, formatMoment(createdAt, language)),
    changedAt
      ? c.changed(changedBy || c.nobody, formatMoment(changedAt, language))
      : "",
  ];
  return (
    <Dialog
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          {mayEdit ? (
            <Button icon={Pencil} onClick={onEdit}>
              {c.edit}
            </Button>
          ) : null}
          {action || (
            <Button tone={mayEdit ? "primary" : "quiet"} onClick={onClose}>
              {c.close}
            </Button>
          )}
        </>
      }
    >
      <Fields>
        {facts.some((fact) => fact?.value) ? <Facts items={facts} /> : null}
        {text ? <WrittenText>{text}</WrittenText> : null}
        {children}
        <p className={styles.hint}>{marks.filter(Boolean).join("; ")}</p>
      </Fields>
    </Dialog>
  );
}
