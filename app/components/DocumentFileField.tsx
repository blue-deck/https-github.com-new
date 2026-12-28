"use client";

import { ExternalLink, FileText, Upload, X } from "lucide-react";
import { useRef } from "react";
import {
  documentStores,
  prepareDocumentFile,
  type DocumentStore,
} from "../lib/documentUpload";
import { offerReload } from "../lib/missingPart";
import styles from "./DocumentFileField.module.css";
import { useLanguage } from "./LanguageProvider";
import { Button, ExternalButton } from "./ui/Button";

const copy = {
  en: {
    open: "Open file",
    missing: "The file is missing. Upload it again.",
    choose: "Choose file",
    chooseOther: "Choose another file",
    replace: "Upload a new version",
    remove: "Remove",
    refused: {
      yacht:
        "This file cannot be used. Choose a PDF, photo, Word or Excel file of up to 25 MB.",
      crew: "This file cannot be used. Choose a PDF or a photo of up to 20 MB.",
    },
  },
  tr: {
    open: "Dosyayı aç",
    missing: "Dosya bulunamadı. Yeniden yükleyin.",
    choose: "Dosya seç",
    chooseOther: "Başka dosya seç",
    replace: "Yeni sürüm yükle",
    remove: "Kaldır",
    refused: {
      yacht:
        "Bu dosya kullanılamaz. En fazla 25 MB PDF, fotoğraf, Word veya Excel dosyası seçin.",
      crew: "Bu dosya kullanılamaz. En fazla 20 MB PDF veya fotoğraf seçin.",
    },
  },
} as const;

/** Opens, chooses, replaces and removes the file that belongs to a document. */
export function DocumentFileField({
  store,
  stored,
  file,
  hint,
  preparing,
  disabled,
  onPreparing,
  onChoose,
  onRemove,
  onProblem,
}: {
  store: DocumentStore;
  /** Link to the file kept so far: null without one, "" when it is gone. */
  stored: string | null;
  /** Chosen here and not stored yet. */
  file: File | null;
  hint?: string;
  /** While a photo is being converted nothing may be saved. */
  preparing: boolean;
  disabled: boolean;
  onPreparing: (preparing: boolean) => void;
  onChoose: (file: File) => void;
  /** For documents that may be kept without a file. */
  onRemove?: () => void;
  onProblem: (problem: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const inputRef = useRef<HTMLInputElement>(null);

  async function prepare(chosen: File | undefined) {
    if (!chosen) return;
    onProblem("");
    onPreparing(true);
    try {
      const ready = await prepareDocumentFile(store, chosen);
      if (ready) onChoose(ready);
      else onProblem(c.refused[store]);
    } catch (error) {
      if (!offerReload(error)) onProblem(c.refused[store]);
    } finally {
      onPreparing(false);
    }
  }

  return (
    <div className={styles.file}>
      {file ? (
        <p className={styles.chosen}>
          <FileText size={18} aria-hidden />
          <span>{file.name}</span>
        </p>
      ) : stored ? (
        <ExternalButton size="small" icon={ExternalLink} href={stored}>
          {c.open}
        </ExternalButton>
      ) : stored === "" ? (
        <p>{c.missing}</p>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept={documentStores[store].accept}
        hidden
        onChange={(event) => {
          void prepare(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <Button
        tone={file || stored !== null ? "quiet" : "secondary"}
        size="small"
        icon={Upload}
        pending={preparing}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        {file ? c.chooseOther : stored !== null ? c.replace : c.choose}
      </Button>
      {onRemove && (file || stored !== null) ? (
        <Button
          tone="quiet"
          size="small"
          icon={X}
          disabled={disabled}
          onClick={onRemove}
        >
          {c.remove}
        </Button>
      ) : null}
      {hint ? <p className={styles.hint}>{hint}</p> : null}
    </div>
  );
}
