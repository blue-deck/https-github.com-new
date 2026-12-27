"use client";

import Image from "next/image";
import { ImagePlus, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CountryFlagField } from "../components/CountryFlagField";
import { useLanguage } from "../components/LanguageProvider";
import { Button, TextButton } from "../components/ui/Button";
import { Dialog } from "../components/ui/Dialog";
import { Field, FieldPair, Fields, FormError } from "../components/ui/Form";
import {
  countryOptionFromCode,
  countryOptionFromNationalityValue,
} from "../lib/countries";
import {
  formatJobYachtType,
  jobYachtTypes,
  type JobYachtType,
} from "../lib/jobPosts";
import { memberApi, MemberApiError } from "../lib/memberApi";
import { photoInputAccept, preparePhotoUpload } from "../lib/photoUpload";
import {
  maximumYachtPhotoBytes,
  yachtPhotoMimeTypes,
  type YachtWorkspaceCard,
} from "../lib/yachtWorkspace";
import styles from "./yachts.module.css";

const copy = {
  en: {
    add: "Add yacht",
    edit: "Yacht details",
    formHelp: "The details that help you and your crew recognize the yacht.",
    name: "Yacht name",
    namePlaceholder: "e.g. M/Y Aurora",
    type: "Yacht type",
    selectType: "Select",
    model: "Model",
    modelPlaceholder: "e.g. Sirena 88",
    crewSize: "Crew size",
    crewPlaceholder: "e.g. 8",
    flag: "Flag",
    selectFlag: "Search country",
    clearFlag: "Clear flag",
    noCountries: "No countries found",
    currentFlag: "Current flag",
    legacyFlagHelp: "Select a country to update it.",
    photo: "Photo",
    photoHelp: "Any photo from your phone or computer.",
    optional: "Optional",
    upload: "Choose photo",
    replace: "Change photo",
    remove: "Remove",
    photoAlt: "Yacht photo preview",
    cancel: "Cancel",
    save: "Save",
  },
  tr: {
    add: "Yat ekle",
    edit: "Yat bilgileri",
    formHelp: "Sizin ve ekibinizin yatı tanımasını sağlayan bilgiler.",
    name: "Yat adı",
    namePlaceholder: "Örn. M/Y Aurora",
    type: "Yat türü",
    selectType: "Seçin",
    model: "Model",
    modelPlaceholder: "Örn. Sirena 88",
    crewSize: "Mürettebat sayısı",
    crewPlaceholder: "Örn. 8",
    flag: "Bayrak",
    selectFlag: "Ülke ara",
    clearFlag: "Bayrağı temizle",
    noCountries: "Ülke bulunamadı",
    currentFlag: "Mevcut bayrak",
    legacyFlagHelp: "Değiştirmek için bir ülke seçin.",
    photo: "Fotoğraf",
    photoHelp: "Telefonunuzdan veya bilgisayarınızdan herhangi bir fotoğraf.",
    optional: "İsteğe bağlı",
    upload: "Fotoğraf seç",
    replace: "Fotoğrafı değiştir",
    remove: "Kaldır",
    photoAlt: "Yat fotoğrafı önizlemesi",
    cancel: "Vazgeç",
    save: "Kaydet",
  },
} as const;

const problems = {
  en: {
    details: "Enter a yacht name, type, model and a crew size from 0 to 999.",
    flag: "Select a flag from the country list.",
    photoSize: "Choose a photo of up to 4 MB.",
    photoFile: "This photo could not be read. Choose another one.",
    limit: "You already have 25 yachts. Edit or delete one of them instead.",
    changed:
      "This yacht was changed in another window. Reload the page and try again.",
    account: "Only captain, owner and management accounts can add a yacht.",
    wait: "Please wait a few minutes before trying again.",
    save: "The yacht could not be saved. Please try again.",
  },
  tr: {
    details:
      "Yat adı, türü, modeli ve 0 ile 999 arasında mürettebat sayısı girin.",
    flag: "Ülke listesinden bir bayrak seçin.",
    photoSize: "En fazla 4 MB büyüklüğünde bir fotoğraf seçin.",
    photoFile: "Bu fotoğraf okunamadı. Başka bir fotoğraf seçin.",
    limit:
      "Zaten 25 yatınız var. Yenisini eklemek yerine birini düzenleyin ya da silin.",
    changed:
      "Yat başka bir pencerede değiştirildi. Sayfayı yenileyip tekrar deneyin.",
    account:
      "Yalnızca kaptan, yat sahibi ve yönetim hesapları yat ekleyebilir.",
    wait: "Tekrar denemeden önce birkaç dakika bekleyin.",
    save: "Yat kaydedilemedi. Lütfen tekrar deneyin.",
  },
} as const;

type Problem = keyof (typeof problems)["en"];

const problemByCode: Record<string, Problem> = {
  photo_too_large: "photoSize",
  invalid_photo: "photoFile",
  invalid_photo_data: "photoFile",
  invalid_photo_type: "photoFile",
  invalid_flag: "flag",
  yacht_limit: "limit",
  yacht_changed: "changed",
  yacht_account_required: "account",
  rate_limited: "wait",
};

/** Adds a yacht, or changes the details of an existing one. */
export function YachtForm({
  yacht,
  onClose,
  onSaved,
}: {
  yacht: YachtWorkspaceCard | null;
  onClose: () => void;
  onSaved: (yacht: YachtWorkspaceCard) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const fileRef = useRef<HTMLInputElement>(null);
  const flagRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState(yacht?.name || "");
  const [yachtType, setYachtType] = useState<string>(yacht?.yachtType || "");
  const [model, setModel] = useState(yacht?.model || "");
  const [crewSize, setCrewSize] = useState(
    yacht?.crewSize == null ? "" : String(yacht.crewSize),
  );
  const [flag, setFlag] = useState(
    countryOptionFromNationalityValue(yacht?.flag)?.code || yacht?.flag || "",
  );
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const shownPhoto = preview || (removePhoto ? null : yacht?.photoUrl);
  const legacyFlag = Boolean(
    flag && !countryOptionFromCode(flag) && flag === yacht?.flag,
  );

  useEffect(() => {
    if (!photo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function choosePhoto(chosen: File | undefined) {
    if (!chosen) return;
    setPreparing(true);
    const file = await preparePhotoUpload(chosen).catch(() => null);
    setPreparing(false);
    if (
      !file ||
      !file.size ||
      !(yachtPhotoMimeTypes as readonly string[]).includes(file.type)
    ) {
      setProblem("photoFile");
      return;
    }
    if (file.size > maximumYachtPhotoBytes) {
      setProblem("photoSize");
      return;
    }
    setProblem(null);
    setPhoto(file);
    setRemovePhoto(false);
  }

  async function save() {
    const crew = Number(crewSize);
    if (
      !name.trim() ||
      !model.trim() ||
      !jobYachtTypes.includes(yachtType as JobYachtType) ||
      !crewSize.trim() ||
      !Number.isInteger(crew) ||
      crew < 0 ||
      crew > 999
    ) {
      setProblem("details");
      return;
    }
    if (!countryOptionFromCode(flag) && !legacyFlag) {
      setProblem("flag");
      flagRef.current?.querySelector("input")?.focus();
      return;
    }

    const form = new FormData();
    form.set("name", name.trim());
    form.set("yachtType", yachtType);
    form.set("model", model.trim());
    form.set("crewSize", String(crew));
    form.set("flag", flag);
    if (photo) form.set("photo", photo);
    if (removePhoto) form.set("removePhoto", "true");

    setProblem(null);
    setSaving(true);
    try {
      const result = await memberApi<{ yacht: YachtWorkspaceCard }>(
        yacht ? `/api/yachts/${yacht.id}` : "/api/yachts",
        { method: yacht ? "PATCH" : "POST", body: form },
      );
      onSaved(result.yacht);
    } catch (error) {
      setProblem(
        (error instanceof MemberApiError && problemByCode[error.code]) ||
          "save",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={yacht ? c.edit : c.add}
      description={yacht ? undefined : c.formHelp}
      busy={saving}
      onClose={onClose}
      onSubmit={() => void save()}
      footer={
        <>
          <Button tone="quiet" onClick={onClose} disabled={saving}>
            {c.cancel}
          </Button>
          <Button
            type="submit"
            tone="primary"
            pending={saving}
            disabled={preparing}
          >
            {yacht ? c.save : c.add}
          </Button>
        </>
      }
    >
      <Fields>
        <Field label={c.name}>
          {(control) => (
            <input
              {...control}
              data-autofocus={yacht ? undefined : true}
              value={name}
              maxLength={120}
              disabled={saving}
              placeholder={c.namePlaceholder}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        <FieldPair>
          <Field label={c.type}>
            {(control) => (
              <select
                {...control}
                value={yachtType}
                disabled={saving}
                onChange={(event) => setYachtType(event.target.value)}
              >
                <option value="" disabled>
                  {c.selectType}
                </option>
                {jobYachtTypes.map((type) => (
                  <option key={type} value={type}>
                    {formatJobYachtType(type, language)}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={c.model}>
            {(control) => (
              <input
                {...control}
                value={model}
                maxLength={120}
                disabled={saving}
                placeholder={c.modelPlaceholder}
                autoComplete="off"
                onChange={(event) => setModel(event.target.value)}
              />
            )}
          </Field>
          <Field label={c.crewSize}>
            {(control) => (
              <input
                {...control}
                type="number"
                inputMode="numeric"
                min={0}
                max={999}
                step={1}
                value={crewSize}
                disabled={saving}
                placeholder={c.crewPlaceholder}
                onChange={(event) => setCrewSize(event.target.value)}
              />
            )}
          </Field>
          <div ref={flagRef} className={styles.flagField}>
            <CountryFlagField
              label={c.flag}
              value={flag}
              placeholder={c.selectFlag}
              clearLabel={c.clearFlag}
              noResults={c.noCountries}
              disabled={saving}
              onChange={setFlag}
            />
            {legacyFlag ? (
              <p className={styles.legacyFlag}>
                {c.currentFlag}: {flag}. {c.legacyFlagHelp}
              </p>
            ) : null}
          </div>
        </FieldPair>
        <div>
          <div className={styles.photoLabel}>
            <span>{c.photo}</span>
            <span>{c.optional}</span>
          </div>
          <div className={styles.uploadArea}>
            <div className={styles.uploadPreview}>
              {shownPhoto ? (
                <Image
                  src={shownPhoto}
                  alt={c.photoAlt}
                  fill
                  unoptimized
                  className={styles.photoImage}
                  sizes="112px"
                />
              ) : (
                <ImagePlus size={30} strokeWidth={1.4} aria-hidden />
              )}
            </div>
            <div className={styles.uploadDetails}>
              <input
                ref={fileRef}
                type="file"
                accept={photoInputAccept}
                hidden
                onChange={(event) => {
                  void choosePhoto(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <div className={styles.uploadActions}>
                <Button
                  size="small"
                  tone="quiet"
                  icon={Upload}
                  pending={preparing}
                  disabled={saving}
                  onClick={() => fileRef.current?.click()}
                >
                  {shownPhoto ? c.replace : c.upload}
                </Button>
                {shownPhoto ? (
                  <TextButton
                    tone="danger"
                    disabled={saving || preparing}
                    onClick={() => {
                      setPhoto(null);
                      setRemovePhoto(true);
                    }}
                  >
                    {c.remove}
                  </TextButton>
                ) : null}
              </div>
              <p>{c.photoHelp}</p>
            </div>
          </div>
        </div>
        <FormError message={problem ? problems[language][problem] : ""} />
      </Fields>
    </Dialog>
  );
}
