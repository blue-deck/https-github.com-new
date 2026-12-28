"use client";

import { Download } from "lucide-react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Fields } from "../../components/ui/Form";
import { Note, Progress } from "../../components/ui/State";
import { answerText } from "../../lib/failureText";
import type { Language } from "../../lib/languages";
import type { AccountCopyState } from "./useAccountCopy";

const copy = {
  en: {
    title: "Download your data",
    text: "Your profile, documents, photos, applications and yachts in one ZIP file.",
    collecting: "Collecting your data…",
    files: (done: number, total: number) => `${done} of ${total} files`,
    ready: (size: string) => `Your file is ready (${size})`,
    open: "The page “Open me” inside it shows everything.",
    care: "It holds personal details. Save it only on a device you trust.",
    missing: (count: number) =>
      count === 1
        ? "One file could not be fetched."
        : `${count} files could not be fetched.`,
    again: "Try again",
    close: "Close",
    save: "Save",
  },
  tr: {
    title: "Verilerinizi indirin",
    text: "Profiliniz, belgeleriniz, fotoğraflarınız, başvurularınız ve yatlarınız tek bir ZIP dosyasında.",
    collecting: "Verileriniz toplanıyor…",
    files: (done: number, total: number) => `${total} dosyadan ${done} tanesi`,
    ready: (size: string) => `Dosyanız hazır (${size})`,
    open: "İçindeki “Beni aç” sayfasında her şeyi okuyabilirsiniz.",
    care: "Kişisel bilgilerinizi içerir. Yalnızca güvendiğiniz bir cihaza kaydedin.",
    missing: (count: number) => `${count} dosya alınamadı.`,
    again: "Yeniden dene",
    close: "Kapat",
    save: "Kaydet",
  },
} as const;

export function AccountCopyDialog({
  state,
  onStart,
  onSave,
  onClose,
}: {
  state: AccountCopyState;
  onStart: () => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const ready = state.step === "ready" ? state : null;
  const again = (
    <Button size="small" onClick={onStart}>
      {c.again}
    </Button>
  );

  return (
    <Dialog
      title={c.title}
      description={c.text}
      onClose={onClose}
      footer={
        <>
          <Button tone="quiet" onClick={onClose}>
            {c.close}
          </Button>
          <Button
            tone="primary"
            icon={Download}
            disabled={!ready}
            onClick={onSave}
          >
            {c.save}
          </Button>
        </>
      }
    >
      <Fields>
        {ready ? (
          <Note
            tone="success"
            title={c.ready(fileSize(ready.archive.size, language))}
          >
            <p>{c.open}</p>
            <p>{c.care}</p>
          </Note>
        ) : null}
        {ready?.missing ? (
          <Note tone="warning" actions={again}>
            {c.missing(ready.missing)}
          </Note>
        ) : null}
        {state.step === "collecting" ? (
          <div role="status">
            <p>
              {c.collecting}{" "}
              {state.total ? c.files(state.done, state.total) : null}
            </p>
            <Progress
              done={state.done}
              total={state.total || 1}
              label={c.collecting}
            />
          </div>
        ) : null}
        {state.step === "failed" ? (
          <Note tone="danger" actions={again}>
            {answerText(state.message, language)}
          </Note>
        ) : null}
      </Fields>
    </Dialog>
  );
}

function fileSize(bytes: number, language: Language) {
  const megabytes = bytes / 1_048_576;
  return `${new Intl.NumberFormat(language === "tr" ? "tr-TR" : "en-GB", {
    maximumFractionDigits: megabytes < 10 ? 1 : 0,
  }).format(Math.max(megabytes, 0.1))} MB`;
}
