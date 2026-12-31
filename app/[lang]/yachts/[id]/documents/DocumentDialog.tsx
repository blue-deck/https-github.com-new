"use client";

import { useState } from "react";
import { DocumentFileField } from "../../../../components/DocumentFileField";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button } from "../../../../components/ui/Button";
import { Dialog } from "../../../../components/ui/Dialog";
import {
  Field,
  FieldPair,
  Fields,
  FormError,
  Switch,
} from "../../../../components/ui/Form";
import { useDocumentFile } from "../../../../lib/documentUpload";
import { failureText } from "../../../../lib/failureText";
import { confirmAction, notify } from "../../../../lib/feedback";
import type { Language } from "../../../../lib/languages";
import { memberApi } from "../../../../lib/memberApi";
import { FileUploadError } from "../../../../lib/storedFiles";
import {
  documentCategoryLabel,
  knownDocumentCategory,
  maximumDocumentTitleLength,
  yachtDocumentCategories,
  type YachtDocument,
} from "../../../../lib/yachtDocuments";

const copy = {
  en: {
    add: "Add document",
    addText: "PDF, photo, Word or Excel file of up to 25 MB.",
    name: "Name",
    namePlaceholder: "e.g. Class certificate",
    category: "Category",
    expiry: "Valid until",
    expiryHint: "BlueDeck reminds you a month before.",
    renewHint: "Enter the date of the new version as well.",
    shared: "Show to the crew",
    sharedHint: "Everybody on board can open it on the page of the yacht.",
    cancel: "Cancel",
    save: "Save",
    remove: "Delete",
    removeTitle: "Delete this document?",
    removeText: "The document and its file are deleted. This cannot be undone.",
    keep: "Keep",
    saved: "Document saved.",
    removed: "Document deleted.",
    fileFirst: "Choose the file first.",
    nameMissing: "Give the document a name.",
    uploadFailed:
      "The file could not be uploaded. Check your connection and try again.",
    storageFull:
      "There is no room for another file on this yacht. Delete a document you no longer need first.",
  },
  tr: {
    add: "Belge ekle",
    addText: "En fazla 25 MB PDF, fotoğraf, Word veya Excel dosyası.",
    name: "Adı",
    namePlaceholder: "Örn. Klas sertifikası",
    category: "Kategori",
    expiry: "Geçerlilik tarihi",
    expiryHint: "BlueDeck bir ay önceden hatırlatır.",
    renewHint: "Yeni sürümün tarihini de girin.",
    shared: "Ekibe göster",
    sharedHint: "Yattaki herkes yatın Belgeler bölümünde açabilir.",
    cancel: "Vazgeç",
    save: "Kaydet",
    remove: "Sil",
    removeTitle: "Bu belge silinsin mi?",
    removeText: "Belge ve dosyası silinir. Bu işlem geri alınamaz.",
    keep: "Kalsın",
    saved: "Belge kaydedildi.",
    removed: "Belge silindi.",
    fileFirst: "Önce dosyayı seçin.",
    nameMissing: "Belgeye bir ad verin.",
    uploadFailed:
      "Dosya yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.",
    storageFull:
      "Bu yatta yeni dosya için yer kalmadı. Önce gerekmeyen bir belgeyi silin.",
  },
} as const;

type DocumentDetails = Pick<
  YachtDocument,
  "title" | "category" | "expiryDate" | "shared"
>;

function detailsOf(document: YachtDocument | null): DocumentDetails {
  return {
    title: document?.title || "",
    category: document
      ? knownDocumentCategory(document.category)
      : yachtDocumentCategories[0],
    expiryDate: document?.expiryDate || null,
    shared: document?.shared || false,
  };
}

/** Adds a document, or shows one so that it can be opened and changed. */
export function DocumentDialog({
  yachtId,
  document,
  onClose,
  onChanged,
  onRemoved,
}: {
  yachtId: string;
  document: YachtDocument | null;
  onClose: () => void;
  onChanged: (change: Partial<DocumentDetails>) => void;
  onRemoved: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [file, setFile] = useState<File | null>(null);
  // While this window is open the document may be changed on another device.
  const [before] = useState(() => detailsOf(document));
  const [title, setTitle] = useState(before.title);
  const [category, setCategory] = useState(before.category);
  const [expiryDate, setExpiryDate] = useState(before.expiryDate || "");
  const [shared, setShared] = useState(before.shared);
  const [busy, setBusy] = useState<"file" | "save" | "remove" | null>(null);
  const [problem, setProblem] = useState("");
  const saveWithFile = useDocumentFile("yacht", yachtId);
  const path = `/api/yachts/${yachtId}/documents`;

  const change: Partial<DocumentDetails> = {};
  if (title.trim() !== before.title) change.title = title.trim();
  if (category !== before.category) change.category = category;
  if ((expiryDate || null) !== before.expiryDate) {
    change.expiryDate = expiryDate || null;
  }
  if (shared !== before.shared) change.shared = shared;
  const changed = !document || Boolean(file) || Object.keys(change).length > 0;

  function choose(chosen: File) {
    setFile(chosen);
    if (!title.trim()) setTitle(titleFromFile(chosen.name, language));
  }

  async function save() {
    setProblem("");
    if (!document && !file) {
      setProblem(c.fileFirst);
      return;
    }
    if (!title.trim()) {
      setProblem(c.nameMissing);
      return;
    }
    setBusy("save");
    try {
      await saveWithFile(file, (stored) =>
        memberApi(document ? `${path}/${document.id}` : path, {
          method: document ? "PATCH" : "POST",
          body: {
            ...(document ? change : { ...before, ...change }),
            ...(file ? { path: stored, fileName: file.name } : {}),
          },
        }),
      );
      onChanged(change);
      notify.success(c.saved);
      onClose();
    } catch (error) {
      setProblem(explain(error));
      setBusy(null);
    }
  }

  async function remove() {
    if (!document) return;
    const confirmed = await confirmAction({
      title: c.removeTitle,
      message: c.removeText,
      confirmLabel: c.remove,
      cancelLabel: c.keep,
    });
    if (!confirmed) return;
    setProblem("");
    setBusy("remove");
    try {
      await memberApi(`${path}/${document.id}`, { method: "DELETE" });
      onRemoved();
      notify.success(c.removed);
      onClose();
    } catch (error) {
      setProblem(explain(error));
      setBusy(null);
    }
  }

  function explain(error: unknown) {
    if (error instanceof FileUploadError) {
      return error.full ? c.storageFull : c.uploadFailed;
    }
    return failureText(error, language);
  }

  return (
    <Dialog
      title={document ? document.title : c.add}
      description={document ? document.fileName : c.addText}
      busy={busy === "save" || busy === "remove"}
      onClose={onClose}
      onSubmit={() => void save()}
      footer={
        <>
          {document ? (
            <Button
              tone="danger"
              pending={busy === "remove"}
              disabled={busy !== null}
              onClick={() => void remove()}
            >
              {c.remove}
            </Button>
          ) : (
            <Button tone="quiet" onClick={onClose} disabled={busy !== null}>
              {c.cancel}
            </Button>
          )}
          <Button
            type="submit"
            tone="primary"
            pending={busy === "save"}
            disabled={busy !== null || !changed}
          >
            {c.save}
          </Button>
        </>
      }
    >
      <Fields>
        <DocumentFileField
          store="yacht"
          stored={document ? document.url : null}
          file={file}
          preparing={busy === "file"}
          disabled={busy !== null}
          onPreparing={(preparing) => setBusy(preparing ? "file" : null)}
          onChoose={choose}
          onProblem={setProblem}
        />
        <Field label={c.name}>
          {(control) => (
            <input
              {...control}
              value={title}
              disabled={busy !== null}
              maxLength={maximumDocumentTitleLength}
              placeholder={c.namePlaceholder}
              autoComplete="off"
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </Field>
        <FieldPair>
          <Field label={c.category}>
            {(control) => (
              <select
                {...control}
                value={category}
                disabled={busy !== null}
                onChange={(event) => setCategory(event.target.value)}
              >
                {yachtDocumentCategories.map((item) => (
                  <option key={item} value={item}>
                    {documentCategoryLabel(item, language)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field
            label={c.expiry}
            optional
            hint={document?.expiryDate && file ? c.renewHint : c.expiryHint}
          >
            {(control) => (
              <input
                {...control}
                type="date"
                value={expiryDate}
                disabled={busy !== null}
                onChange={(event) => setExpiryDate(event.target.value)}
              />
            )}
          </Field>
        </FieldPair>
        <Switch
          label={c.shared}
          hint={c.sharedHint}
          checked={shared}
          disabled={busy !== null}
          onChange={setShared}
        />
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}

/** "class_certificate-2027.pdf" becomes "Class certificate 2027". */
function titleFromFile(name: string, language: Language) {
  const words = name
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maximumDocumentTitleLength);
  return words ? words[0].toLocaleUpperCase(language) + words.slice(1) : "";
}
