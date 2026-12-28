"use client";

import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Fields, FormError } from "../../components/ui/Form";
import { notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import { memberApi, memberApiMessage } from "../../lib/memberApi";

const copy = {
  en: {
    title: "Name and surname",
    hint: "It is shown on your profile, your CV and your applications.",
    hintRunsYachts: "Crew and applicants see this name.",
    missing: "Enter your name and surname.",
    saved: "Your name was changed.",
    cancel: "Cancel",
    save: "Save",
  },
  tr: {
    title: "Ad ve soyad",
    hint: "Profilinizde, CV’nizde ve başvurularınızda bu ad görünür.",
    hintRunsYachts: "Mürettebat ve başvuranlar bu adı görür.",
    missing: "Adınızı ve soyadınızı girin.",
    saved: "Adınız değiştirildi.",
    cancel: "Vazgeç",
    save: "Kaydet",
  },
} as const;

export function NameDialog({
  name,
  hasProfile,
  onClose,
  onChanged,
}: {
  name: string;
  hasProfile: boolean;
  onClose: () => void;
  onChanged: (change: { name: string }) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [value, setValue] = useState(name);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const next = value.replace(/\s+/g, " ").trim();

  async function save() {
    if (next.length < 2) {
      setProblem(c.missing);
      return;
    }
    setProblem("");
    setSaving(true);
    try {
      await memberApi("/api/account", {
        method: "PATCH",
        body: { name: next },
      });
      onChanged({ name: next });
      notify.success(c.saved);
      onClose();
    } catch (error) {
      setProblem(translatePhrase(memberApiMessage(error), language));
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={c.title}
      busy={saving}
      onClose={onClose}
      onSubmit={() => void save()}
      footer={
        <>
          <Button tone="quiet" disabled={saving} onClick={onClose}>
            {c.cancel}
          </Button>
          <Button
            type="submit"
            tone="primary"
            pending={saving}
            disabled={next === name}
          >
            {c.save}
          </Button>
        </>
      }
    >
      <Fields>
        <Field label={c.title} hint={hasProfile ? c.hint : c.hintRunsYachts}>
          {(control) => (
            <input
              {...control}
              data-autofocus
              value={value}
              maxLength={120}
              autoComplete="name"
              onChange={(event) => setValue(event.target.value)}
            />
          )}
        </Field>
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
