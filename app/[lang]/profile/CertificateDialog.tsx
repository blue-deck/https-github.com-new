"use client";

import { useState } from "react";
import { DocumentFileField } from "../../components/DocumentFileField";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Field, Fields, FormError, Switch } from "../../components/ui/Form";
import {
  certificateCatalog,
  certificateCategory,
  type CrewCertificate,
} from "../../lib/crewCertificates";
import { useDocumentFile } from "../../lib/documentUpload";
import { confirmAction, notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import { memberApi, MemberApiError, memberApiMessage } from "../../lib/memberApi";
import { FileUploadError } from "../../lib/storedFiles";

const recordsPath = "/api/crew-profile/related";
const ownName = "other";

const copy = {
  en: {
    add: "Add document",
    addText: "A passport, visa, licence or certificate.",
    kind: "Document",
    kindPlaceholder: "Select",
    other: "Other – write the name",
    name: "Name of the document",
    file: "Only you can open the file.",
    noExpiry: "Does not expire",
    expiry: "Valid until",
    expiryHint: "BlueDeck reminds you 3 months before.",
    renewHint: "Enter the date of the new version as well.",
    showOnCv: "Show on my CV",
    shownHint: "The captain of your yacht also sees its name and date.",
    hiddenHint: "Only you see this document.",
    cancel: "Cancel",
    save: "Save",
    remove: "Delete",
    removeTitle: "Delete this document?",
    removeText:
      "The document and its file are deleted from your profile. This cannot be undone.",
    keep: "Keep",
    saved: "Document saved.",
    removed: "Document deleted.",
    kindMissing: "Select the document first.",
    nameMissing: "Write the name of the document.",
    uploadFailed:
      "The file could not be uploaded. Check your connection and try again.",
    storageFull:
      "There is no room for another file. Delete one you no longer need first.",
    gone: "This document no longer exists.",
    full: "Your profile can hold up to 100 documents.",
  },
  tr: {
    add: "Belge ekle",
    addText: "Pasaport, vize, ehliyet ya da sertifika.",
    kind: "Belge",
    kindPlaceholder: "Seçin",
    other: "Diğer – adını yazın",
    name: "Belgenin adı",
    file: "Dosyayı yalnızca siz açabilirsiniz.",
    noExpiry: "Süresi dolmaz",
    expiry: "Geçerlilik tarihi",
    expiryHint: "BlueDeck 3 ay önceden hatırlatır.",
    renewHint: "Yeni sürümün tarihini de girin.",
    showOnCv: "CV'mde göster",
    shownHint: "Yatınızın kaptanı da adını ve tarihini görür.",
    hiddenHint: "Bu belgeyi yalnızca siz görürsünüz.",
    cancel: "Vazgeç",
    save: "Kaydet",
    remove: "Sil",
    removeTitle: "Bu belge silinsin mi?",
    removeText:
      "Belge ve dosyası profilinizden silinir. Bu işlem geri alınamaz.",
    keep: "Kalsın",
    saved: "Belge kaydedildi.",
    removed: "Belge silindi.",
    kindMissing: "Önce belgeyi seçin.",
    nameMissing: "Belgenin adını yazın.",
    uploadFailed:
      "Dosya yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.",
    storageFull:
      "Yeni dosya için yer kalmadı. Önce gerekmeyen bir dosyayı silin.",
    gone: "Bu belge artık yok.",
    full: "Profilinize en fazla 100 belge ekleyebilirsiniz.",
  },
} as const;

/** Adds a paper to the crew member's profile, or changes one. */
export function CertificateDialog({
  profileId,
  certificate,
  onClose,
  onChanged,
}: {
  profileId: string;
  certificate: CrewCertificate | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const before = {
    name: certificate?.document_type || "",
    expiryDate: certificate?.expiry_date || "",
    noExpiry: certificate?.no_expiry || false,
    showOnCv: certificate?.show_on_cv ?? true,
  };
  const listed = !before.name || Boolean(certificateCategory(before.name));
  const [kind, setKind] = useState(listed ? before.name : ownName);
  const [name, setName] = useState(listed ? "" : before.name);
  const [expiryDate, setExpiryDate] = useState(before.expiryDate);
  const [noExpiry, setNoExpiry] = useState(before.noExpiry);
  const [showOnCv, setShowOnCv] = useState(before.showOnCv);
  const [file, setFile] = useState<File | null>(null);
  const [fileRemoved, setFileRemoved] = useState(false);
  const [busy, setBusy] = useState<"file" | "save" | "remove" | null>(null);
  const [problem, setProblem] = useState("");
  const saveWithFile = useDocumentFile("crew", profileId);

  const documentName = kind === ownName ? name.trim() : kind;
  const stored =
    certificate?.has_file && !fileRemoved ? certificate.file_url : null;
  const changed =
    !certificate ||
    Boolean(file) ||
    fileRemoved ||
    documentName !== before.name ||
    noExpiry !== before.noExpiry ||
    (!noExpiry && expiryDate !== before.expiryDate) ||
    showOnCv !== before.showOnCv;

  async function save() {
    setProblem("");
    if (!documentName) {
      setProblem(kind === ownName ? c.nameMissing : c.kindMissing);
      return;
    }
    setBusy("save");
    try {
      await saveWithFile(file, (stored) =>
        memberApi(recordsPath, {
          method: "POST",
          body: {
            action: "save",
            kind: "document",
            profileId,
            ...(certificate ? { id: certificate.id } : {}),
            payload: {
              document_type: documentName,
              category: certificateCategory(documentName) || "Other",
              expiry_date: noExpiry ? null : expiryDate || null,
              no_expiry: noExpiry,
              show_on_cv: showOnCv,
              ...(stored
                ? { file_url: stored }
                : fileRemoved
                  ? { file_url: null }
                  : {}),
            },
          },
        }),
      );
      onChanged();
      notify.success(c.saved);
      onClose();
    } catch (error) {
      setProblem(explain(error));
      setBusy(null);
    }
  }

  async function remove() {
    if (!certificate) return;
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
      await memberApi(recordsPath, {
        method: "POST",
        body: {
          action: "delete",
          kind: "document",
          profileId,
          id: certificate.id,
        },
      });
      onChanged();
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
    if (error instanceof MemberApiError) {
      if (error.status === 404) return c.gone;
      if (error.status === 409) return c.full;
    }
    return translatePhrase(memberApiMessage(error), language);
  }

  return (
    <Dialog
      title={
        certificate ? translatePhrase(before.name, language) || c.kind : c.add
      }
      description={certificate ? undefined : c.addText}
      busy={busy === "save" || busy === "remove"}
      onClose={onClose}
      onSubmit={() => void save()}
      footer={
        <>
          {certificate ? (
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
        <Field label={c.kind}>
          {(control) => (
            <select
              {...control}
              value={kind}
              disabled={busy !== null}
              onChange={(event) => setKind(event.target.value)}
            >
              <option value="" disabled>
                {c.kindPlaceholder}
              </option>
              {certificateCatalog.map((group) => (
                <optgroup
                  key={group.category}
                  label={translatePhrase(group.category, language)}
                >
                  {group.items.map((item) => (
                    <option key={item} value={item}>
                      {translatePhrase(item, language)}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value={ownName}>{c.other}</option>
            </select>
          )}
        </Field>
        {kind === ownName ? (
          <Field label={c.name}>
            {(control) => (
              <input
                {...control}
                value={name}
                disabled={busy !== null}
                maxLength={160}
                autoComplete="off"
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>
        ) : null}
        <Switch
          label={c.noExpiry}
          checked={noExpiry}
          disabled={busy !== null}
          onChange={setNoExpiry}
        />
        {noExpiry ? null : (
          <Field
            label={c.expiry}
            optional
            hint={before.expiryDate && file ? c.renewHint : c.expiryHint}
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
        )}
        <DocumentFileField
          store="crew"
          stored={stored}
          file={file}
          hint={c.file}
          preparing={busy === "file"}
          disabled={busy !== null}
          onPreparing={(preparing) => setBusy(preparing ? "file" : null)}
          onChoose={setFile}
          onRemove={() => {
            if (file) setFile(null);
            else setFileRemoved(true);
          }}
          onProblem={setProblem}
        />
        <Switch
          label={c.showOnCv}
          hint={showOnCv ? c.shownHint : c.hiddenHint}
          checked={showOnCv}
          disabled={busy !== null}
          onChange={setShowOnCv}
        />
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
