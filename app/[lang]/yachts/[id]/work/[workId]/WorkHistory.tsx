"use client";

import { SendHorizontal } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { Button } from "../../../../../components/ui/Button";
import { Card, CardBody, WrittenText } from "../../../../../components/ui/Card";
import { Field, FormError } from "../../../../../components/ui/Form";
import { formatDay, formatMoment } from "../../../../../lib/dates";
import { failureText } from "../../../../../lib/failureText";
import type { Language } from "../../../../../lib/languages";
import { memberApi } from "../../../../../lib/memberApi";
import { priorityLabels, statusLabels } from "../../../../../lib/workLabels";
import {
  maximumWorkNote,
  type WorkNote,
  type WorkPriority,
  type WorkStatus,
} from "../../../../../lib/yachtWork";
import styles from "./work.module.css";

const copy = {
  en: {
    title: "Notes and history",
    write: "Write a note",
    example: "Part is ordered, arrives on Friday",
    send: "Add note",
    nobody: "A former member",
  },
  tr: {
    title: "Notlar ve geçmiş",
    write: "Not yazın",
    example: "Parça sipariş edildi, cuma geliyor",
    send: "Notu ekle",
    nobody: "Eski bir üye",
  },
} as const;

/** What everybody on board wrote about it, and how it went on. */
export function WorkHistory({
  address,
  notes,
  onChanged,
}: {
  /** Where the entry comes from; its notes are below it. */
  address: string;
  notes: readonly WorkNote[];
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [text, setText] = useState("");
  // Sent once more after a lost answer it stays one note.
  const [id, setId] = useState(() => crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");

  async function send() {
    if (!text.trim() || sending) return;
    setProblem("");
    setSending(true);
    try {
      await memberApi(`${address}/notes`, {
        method: "POST",
        body: { id, text: text.trim() },
      });
      setText("");
      setId(crypto.randomUUID());
      onChanged();
    } catch (error) {
      setProblem(failureText(error, language));
    } finally {
      setSending(false);
    }
  }

  return (
    <Card title={c.title}>
      <CardBody>
        {notes.length ? (
          <ol className={styles.history}>
            {notes.map((note) => (
              <li key={note.id} data-kind={note.kind}>
                {note.kind === "note" ? (
                  <>
                    <strong>{note.by || c.nobody}</strong>
                    <WrittenText>{note.text}</WrittenText>
                  </>
                ) : (
                  <p>{stepText(note, note.by || c.nobody, language)}</p>
                )}
                <time dateTime={note.at}>
                  {formatMoment(note.at, language)}
                </time>
              </li>
            ))}
          </ol>
        ) : null}
        <form
          className={styles.write}
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <Field label={c.write}>
            {(control) => (
              <textarea
                {...control}
                rows={2}
                value={text}
                placeholder={c.example}
                maxLength={maximumWorkNote}
                onChange={(event) => setText(event.target.value)}
              />
            )}
          </Field>
          <FormError message={problem} />
          <Button
            type="submit"
            icon={SendHorizontal}
            pending={sending}
            disabled={!text.trim()}
          >
            {c.send}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

/** One step in the history as a sentence. */
function stepText(
  { kind, to, by }: WorkNote,
  name: string,
  language: Language,
) {
  const tr = language === "tr";
  switch (kind) {
    case "status": {
      const label = statusLabels[to as WorkStatus]?.[language] || to;
      if (to === "done")
        return tr ? `${name} işi bitirdi` : `${name} finished it`;
      return tr
        ? `${name} durumu “${label}” yaptı`
        : `${name} set it to “${label}”`;
    }
    case "priority": {
      const label = priorityLabels[to as WorkPriority]?.[language] || to;
      return tr
        ? `${name} önceliği “${label}” yaptı`
        : `${name} set the priority to “${label}”`;
    }
    case "person":
      if (!to) {
        return tr
          ? `${name} işi yapacak kişiyi kaldırdı`
          : `${name} left it open who does it`;
      }
      if (to === by) return tr ? `${name} işi üstlendi` : `${name} took it on`;
      return tr ? `${name} işi verdi: ${to}` : `${name} gave it to ${to}`;
    default: {
      const day = formatDay(to, language);
      if (!day) {
        return tr ? `${name} son günü kaldırdı` : `${name} removed the day`;
      }
      return tr
        ? `${name} son günü belirledi: ${day}`
        : `${name} set the day: ${day}`;
    }
  }
}
