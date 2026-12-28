"use client";

import { useState } from "react";
import { DocumentFileField } from "../../components/DocumentFileField";
import { FormDialog, textsFor } from "../../components/FormDialog";
import { useLanguage } from "../../components/LanguageProvider";
import { Field, Switch } from "../../components/ui/Form";
import {
  certificateCatalog,
  certificateCategory,
  type CrewCertificate,
} from "../../lib/crewCertificates";
import { checkCertificate } from "../../lib/crewProfileRequest";
import { useDocumentFile } from "../../lib/documentUpload";
import { translatePhrase } from "../../lib/i18n";
import { MemberApiError } from "../../lib/memberApi";
import { changeOwnProfile } from "../../lib/ownProfile";
import { FileUploadError } from "../../lib/storedFiles";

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
    expiryHint: "BlueDeck reminds you a month before.",
    renewHint: "Enter the date of the new version as well.",
    onCv: "Show on my CV",
    shownHint: "The captain of your yacht also sees its name and date.",
    hiddenHint: "Only you see this document.",
    removeTitle: "Delete this document?",
    removeText:
      "The document and its file are deleted from your profile. This cannot be undone.",
    saved: "Document saved.",
    removed: "Document deleted.",
    kindMissing: "Choose the document first.",
    nameMissing: "Enter the name of the document.",
    dateWrong: "Check the date.",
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
    expiryHint: "BlueDeck bir ay önceden hatırlatır.",
    renewHint: "Yeni sürümün tarihini de girin.",
    onCv: "CV’mde göster",
    shownHint: "Yatınızın kaptanı da adını ve tarihini görür.",
    hiddenHint: "Bu belgeyi yalnızca siz görürsünüz.",
    removeTitle: "Bu belge silinsin mi?",
    removeText:
      "Belge ve dosyası profilinizden silinir. Bu işlem geri alınamaz.",
    saved: "Belge kaydedildi.",
    removed: "Belge silindi.",
    kindMissing: "Önce belgeyi seçin.",
    nameMissing: "Belgenin adını yazın.",
    dateWrong: "Tarihi kontrol edin.",
    uploadFailed:
      "Dosya yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.",
    storageFull:
      "Yeni dosya için yer kalmadı. Önce gerekmeyen bir dosyayı silin.",
    gone: "Bu belge artık yok.",
    full: "Profilinize en fazla 100 belge ekleyebilirsiniz.",
  },
} as const;

type CertificateForm = {
  /** A name from the list, or `ownName` for one that is not there. */
  kind: string;
  name: string;
  neverExpires: boolean;
  validUntil: string;
  onCv: boolean;
  file: File | null;
  fileRemoved: boolean;
};

const entryOf = (form: CertificateForm) => ({
  name: form.kind === ownName ? form.name : form.kind,
  validUntil: form.neverExpires ? "" : form.validUntil,
  neverExpires: form.neverExpires,
  onCv: form.onCv,
});

/** Adds a paper to the crew member's profile, or changes one. */
export function CertificateDialog({
  profileId,
  certificate,
  onClose,
}: {
  profileId: string;
  certificate: CrewCertificate | null;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const saveWithFile = useDocumentFile("crew", profileId);
  // The id is chosen here, so that a second attempt never adds it twice.
  const [id] = useState(() => certificate?.id || crypto.randomUUID());
  const address = `/certificates/${id}`;
  const name = certificate?.name || "";
  const listed = !name || Boolean(certificateCategory(name));

  function explain(error: unknown) {
    if (error instanceof FileUploadError) {
      return error.full ? c.storageFull : c.uploadFailed;
    }
    if (!(error instanceof MemberApiError)) return undefined;
    return { not_found: c.gone, full: c.full }[error.code];
  }

  return (
    <FormDialog<CertificateForm>
      title={name ? translatePhrase(name, language) : c.add}
      description={certificate ? undefined : c.addText}
      start={{
        kind: listed ? name : ownName,
        name: listed ? "" : name,
        neverExpires: certificate?.neverExpires ?? false,
        validUntil: certificate?.validUntil || "",
        onCv: certificate?.onCv ?? true,
        file: null,
        fileRemoved: false,
      }}
      check={(form) =>
        textsFor(checkCertificate(entryOf(form)).problems, {
          name: form.kind === ownName ? c.nameMissing : c.kindMissing,
          validUntil: c.dateWrong,
        })
      }
      send={(form) =>
        saveWithFile(form.file, (stored) =>
          changeOwnProfile(
            {
              method: "PUT",
              body: {
                ...entryOf(form),
                ...(stored
                  ? { file: stored }
                  : form.fileRemoved
                    ? { file: null }
                    : {}),
              },
            },
            address,
          ),
        )
      }
      done={c.saved}
      explain={explain}
      removal={
        certificate
          ? {
              title: c.removeTitle,
              text: c.removeText,
              done: c.removed,
              send: () => changeOwnProfile({ method: "DELETE" }, address),
            }
          : undefined
      }
      onClose={onClose}
    >
      {({ form, set, problem, disabled, ...parts }) => (
        <>
          <Field
            label={c.kind}
            error={form.kind === ownName ? undefined : problem("name")}
          >
            {(control) => (
              <select
                {...control}
                value={form.kind}
                disabled={disabled}
                onChange={(event) => set("kind", event.target.value)}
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
          {form.kind === ownName ? (
            <Field label={c.name} error={problem("name")}>
              {(control) => (
                <input
                  {...control}
                  value={form.name}
                  disabled={disabled}
                  maxLength={160}
                  autoComplete="off"
                  onChange={(event) => set("name", event.target.value)}
                />
              )}
            </Field>
          ) : null}
          <Switch
            label={c.noExpiry}
            checked={form.neverExpires}
            disabled={disabled}
            onChange={(never) => set("neverExpires", never)}
          />
          {form.neverExpires ? null : (
            <Field
              label={c.expiry}
              optional
              hint={
                certificate?.validUntil && form.file
                  ? c.renewHint
                  : c.expiryHint
              }
              error={problem("validUntil")}
            >
              {(control) => (
                <input
                  {...control}
                  type="date"
                  value={form.validUntil}
                  disabled={disabled}
                  onChange={(event) => set("validUntil", event.target.value)}
                />
              )}
            </Field>
          )}
          <DocumentFileField
            store="crew"
            stored={
              certificate?.hasFile && !form.fileRemoved
                ? certificate.file
                : null
            }
            file={form.file}
            hint={c.file}
            preparing={parts.preparing}
            disabled={disabled || parts.preparing}
            onPreparing={parts.onPreparing}
            onChoose={(file) => set("file", file)}
            onRemove={() => {
              if (form.file) set("file", null);
              else set("fileRemoved", true);
            }}
            onProblem={parts.onProblem}
          />
          <Switch
            label={c.onCv}
            hint={form.onCv ? c.shownHint : c.hiddenHint}
            checked={form.onCv}
            disabled={disabled}
            onChange={(onCv) => set("onCv", onCv)}
          />
        </>
      )}
    </FormDialog>
  );
}
