"use client";

import { Camera, LoaderCircle, X } from "lucide-react";
import { notify } from "../../lib/feedback";
import { photoFileLimit, photoFileTypes } from "../../lib/photoFiles";
import { useLanguage } from "../LanguageProvider";
import { FieldGroup } from "./Form";
import { Photo } from "./Photo";
import styles from "./Photos.module.css";
import uiStyles from "./ui.module.css";
import { useChosenPhoto } from "./useChosenPhoto";
import { usePhotosPicker } from "./usePhotoPicker";

const copy = {
  en: {
    add: "Add photo",
    remove: (place: number) => `Remove photo ${place}`,
    photo: (place: number) => `Photo ${place}`,
    unusable: "This photo could not be used. Choose another one.",
  },
  tr: {
    add: "Fotoğraf ekle",
    remove: (place: number) => `${place}. fotoğrafı kaldır`,
    photo: (place: number) => `Fotoğraf ${place}`,
    unusable: "Bu fotoğraf kullanılamadı. Başka bir fotoğraf seçin.",
  },
} as const;

/** A photo that waits to be sent. With the same id it is never stored twice. */
export type NewPhoto = { id: string; file: File };

/** Photos that are sent together with the form around them. */
export function NewPhotos({
  label,
  hint,
  photos,
  most,
  disabled,
  onChange,
  onPreparing,
}: {
  label: string;
  hint?: string;
  photos: readonly NewPhoto[];
  most: number;
  disabled?: boolean;
  onChange: (photos: NewPhoto[]) => void;
  /** A photo is being made ready; the form must not be sent without it. */
  onPreparing?: (started: boolean) => void;
}) {
  const c = copy[useLanguage().language];
  const picker = usePhotosPicker(
    (files) => {
      const usable = files.filter(
        ({ size, type }) =>
          size <= photoFileLimit &&
          photoFileTypes.some((known) => known === type),
      );
      if (usable.length < files.length) notify.error(c.unusable);
      onChange([
        ...photos,
        ...usable.map((file) => ({ id: crypto.randomUUID(), file })),
      ]);
    },
    { most: most - photos.length, onPreparing },
  );
  return (
    <FieldGroup label={label} hint={hint} optional>
      {picker.input}
      <ul className={styles.newPhotos}>
        {photos.map(({ id, file }, index) => (
          <li key={id}>
            <ChosenPhoto file={file} label={c.photo(index + 1)} />
            <button
              type="button"
              className={styles.takeOut}
              aria-label={c.remove(index + 1)}
              disabled={disabled}
              onClick={() =>
                onChange(photos.filter((photo) => photo.id !== id))
              }
            >
              <X aria-hidden />
            </button>
          </li>
        ))}
        {photos.length < most ? (
          <li>
            <button
              type="button"
              className={styles.addPhoto}
              disabled={disabled || picker.preparing}
              aria-busy={picker.preparing || undefined}
              onClick={picker.open}
            >
              {picker.preparing ? (
                <LoaderCircle className={uiStyles.spinner} aria-hidden />
              ) : (
                <Camera aria-hidden />
              )}
              {c.add}
            </button>
          </li>
        ) : null}
      </ul>
    </FieldGroup>
  );
}

function ChosenPhoto({ file, label }: { file: File; label: string }) {
  return <Photo link={useChosenPhoto(file)} alt={label} />;
}
