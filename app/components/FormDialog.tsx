"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { failureText } from "../lib/failureText";
import { confirmAction, notify } from "../lib/feedback";
import { useLanguage } from "./LanguageProvider";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { Fields, FormError } from "./ui/Form";

const copy = {
  en: {
    cancel: "Cancel",
    save: "Save",
    remove: "Delete",
    keep: "Keep",
    correct: "Please correct what is marked in red.",
    wrong: "Please check this.",
  },
  tr: {
    cancel: "Vazgeç",
    save: "Kaydet",
    remove: "Sil",
    keep: "Kalsın",
    correct: "Lütfen kırmızıyla işaretli yerleri düzeltin.",
    wrong: "Lütfen burayı kontrol edin.",
  },
} as const;

type Problems = Record<string, string | undefined>;

/** The texts for these fields; one without a text of its own gets a usual one. */
export function textsFor(
  fields: readonly string[],
  texts: Problems = {},
): Problems {
  return Object.fromEntries(fields.map((field) => [field, texts[field]]));
}

/** What the fields of a <FormDialog> work with. */
export type FormParts<Form> = {
  form: Form;
  set: <Field extends keyof Form>(field: Field, value: Form[Field]) => void;
  /** What is wrong with a field, once somebody has tried to save. */
  problem: (field: string) => string | undefined;
  disabled: boolean;
  /** While a chosen file is made ready nothing can be saved. */
  preparing: boolean;
  onPreparing: (started: boolean) => void;
  /** Says below the fields what went wrong with one of them. */
  onProblem: (text: string) => void;
};

/**
 * A window with a form: it marks what has to be corrected, saves the rest and
 * asks before something is lost that was entered.
 */
export function FormDialog<Form extends object>({
  title,
  description,
  start,
  check = () => ({}),
  send,
  done,
  sendLabel,
  alwaysSend = false,
  explain,
  removal,
  onClose,
  children,
}: {
  title: string;
  description?: ReactNode;
  /** What the form holds when it opens. */
  start: Form;
  /** What has to be corrected and why, by the name of the field. */
  check?: (form: Form) => Problems;
  /** Saves the form. `changed` holds only what is not as before. */
  send: (form: Form, changed: Partial<Form>) => Promise<unknown>;
  /** Said once it is saved. */
  done: string;
  /** What the button says, unless it is "Save". */
  sendLabel?: string;
  /** Saving means something even when nothing was filled in. */
  alwaysSend?: boolean;
  /** A better text for an error than the usual one. */
  explain?: (error: unknown) => string | undefined;
  /** For something that can be deleted altogether. */
  removal?: {
    title: string;
    text: string;
    done: string;
    send: () => Promise<unknown>;
  };
  onClose: () => void;
  children: (parts: FormParts<Form>) => ReactNode;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const fieldsRef = useRef<HTMLDivElement>(null);
  // What is loaded anew meanwhile does not change what somebody began with.
  const [before] = useState(start);
  const [form, setForm] = useState(start);
  const [busy, setBusy] = useState<"prepare" | "save" | "remove" | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [failure, setFailure] = useState("");

  const saving = busy === "save" || busy === "remove";
  const problems: Problems = attempts ? check(form) : {};
  const fields = Object.keys(form) as Array<keyof Form>;
  const changes = fields.filter((field) => !alike(form[field], before[field]));

  useEffect(() => {
    if (!attempts) return;
    fieldsRef.current
      ?.querySelector<HTMLElement>(
        '[data-invalid="true"] :is(input, select, textarea)',
      )
      ?.focus();
  }, [attempts]);

  async function run(action: "save" | "remove", done: string) {
    setBusy(action);
    try {
      if (action === "remove") await removal?.send();
      else {
        const changed = changes.map((field) => [field, form[field]]);
        await send(form, Object.fromEntries(changed));
      }
      notify.success(done);
      onClose();
    } catch (error) {
      setFailure(explain?.(error) || failureText(error, language));
      setBusy(null);
    }
  }

  function save() {
    const wrong = Object.keys(check(form)).length > 0;
    setAttempts(attempts + 1);
    setFailure(wrong ? c.correct : "");
    if (wrong) return;
    if (changes.length || alwaysSend) void run("save", done);
    else onClose();
  }

  async function remove() {
    if (!removal) return;
    const confirmed = await confirmAction({
      title: removal.title,
      message: removal.text,
      confirmLabel: c.remove,
      cancelLabel: c.keep,
    });
    if (!confirmed) return;
    setFailure("");
    await run("remove", removal.done);
  }

  return (
    <Dialog
      title={title}
      description={description}
      busy={saving}
      unsaved={changes.length > 0}
      onClose={onClose}
      onSubmit={() => {
        if (!busy) save();
      }}
      footer={
        <>
          {removal ? (
            <Button
              tone="danger"
              pending={busy === "remove"}
              disabled={busy !== null}
              onClick={() => void remove()}
            >
              {c.remove}
            </Button>
          ) : (
            <Button tone="quiet" disabled={saving} onClick={onClose}>
              {c.cancel}
            </Button>
          )}
          <Button
            type="submit"
            tone="primary"
            pending={busy === "save"}
            disabled={busy !== null}
          >
            {sendLabel || c.save}
          </Button>
        </>
      }
    >
      <div ref={fieldsRef}>
        <Fields>
          {children({
            form,
            set: (field, value) => {
              setFailure("");
              setForm((current) => ({ ...current, [field]: value }));
            },
            problem: (field) =>
              field in problems ? problems[field] || c.wrong : undefined,
            disabled: saving,
            preparing: busy === "prepare",
            onPreparing: (started) => setBusy(started ? "prepare" : null),
            onProblem: setFailure,
          })}
          <FormError message={failure} />
        </Fields>
      </div>
    </Dialog>
  );
}

function alike(one: unknown, other: unknown) {
  return one instanceof File || other instanceof File
    ? one === other
    : JSON.stringify(one) === JSON.stringify(other);
}
