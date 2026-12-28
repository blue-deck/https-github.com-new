"use client";

import { ImagePlus, Upload } from "lucide-react";
import type { ReactNode } from "react";
import { notify } from "../../lib/feedback";
import { photoFileLimit, photoFileTypes } from "../../lib/photoFiles";
import { useLanguage } from "../LanguageProvider";
import { Button, TextButton } from "./Button";
import { FieldGroup } from "./Form";
import { Photo } from "./Photo";
import styles from "./ui.module.css";
import { useChosenPhoto } from "./useChosenPhoto";
import { usePhotoPicker } from "./usePhotoPicker";

const copy = {
  en: {
    choose: "Choose photo",
    change: "Change photo",
    remove: "Remove",
    unusable: "This photo could not be used. Choose another one.",
  },
  tr: {
    choose: "Fotoğraf seç",
    change: "Fotoğrafı değiştir",
    remove: "Kaldır",
    unusable: "Bu fotoğraf kullanılamadı. Başka bir fotoğraf seçin.",
  },
} as const;

/**
 * A photo that is sent together with the form around it: the file that was
 * just chosen, or the link of the one that is stored already.
 */
export function PhotoField({
  label,
  hint,
  optional,
  alt,
  photo,
  wide,
  disabled,
  onChange,
  onPreparing,
}: {
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  /** What the photo is, for somebody who cannot see it. */
  alt: string;
  photo: File | string;
  /** For a photo that later stands across a whole page. */
  wide?: boolean;
  disabled?: boolean;
  onChange: (photo: File | "") => void;
  /** A photo is being made ready; the form must not be sent without it. */
  onPreparing?: (started: boolean) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const chosen = useChosenPhoto(photo instanceof File ? photo : null);
  const picker = usePhotoPicker((file) => {
    if (
      file.size > photoFileLimit ||
      !photoFileTypes.some((type) => type === file.type)
    ) {
      notify.error(c.unusable);
    } else {
      onChange(file);
    }
  }, onPreparing);
  return (
    <FieldGroup label={label} optional={optional}>
      <div className={styles.photoField} data-wide={wide}>
        <div className={styles.photoPreview}>
          <Photo
            link={photo instanceof File ? chosen : photo}
            size="medium"
            alt={alt}
          >
            <ImagePlus size={30} strokeWidth={1.4} aria-hidden />
          </Photo>
        </div>
        <div>
          {picker.input}
          <div className={styles.photoActions}>
            <Button
              size="small"
              icon={Upload}
              pending={picker.preparing}
              disabled={disabled}
              onClick={picker.open}
            >
              {photo ? c.change : c.choose}
            </Button>
            {photo ? (
              <TextButton
                tone="danger"
                disabled={disabled || picker.preparing}
                onClick={() => onChange("")}
              >
                {c.remove}
              </TextButton>
            ) : null}
          </div>
          {hint ? <p className={styles.hint}>{hint}</p> : null}
        </div>
      </div>
    </FieldGroup>
  );
}
