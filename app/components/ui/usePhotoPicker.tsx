"use client";

import { useRef, useState } from "react";
import { notify } from "../../lib/feedback";
import { offerReload } from "../../lib/missingPart";
import { photoInputAccept, preparePhotoUpload } from "../../lib/photoUpload";
import {
  isStorable,
  maximumImageUploadBytes,
  safeImageUploadMimeTypes,
} from "../../lib/storage";
import { useLanguage } from "../LanguageProvider";

const copy = {
  en: "This photo could not be used. Choose a JPG, PNG, WebP or iPhone photo of up to 10 MB.",
  tr: "Bu fotoğraf kullanılamadı. En fazla 10 MB büyüklüğünde bir JPG, PNG, WebP ya da iPhone fotoğrafı seçin.",
} as const;

/**
 * Opens the camera or the photo library and hands over a photo that is ready
 * to be stored. Render `input` anywhere next to the button that calls `open`.
 * `onPreparing` lets the form around it wait for the photo.
 */
export function usePhotoPicker(
  onPhoto: (photo: File) => void,
  onPreparing?: (started: boolean) => void,
) {
  const { language } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);

  async function prepare(chosen: File) {
    setPreparing(true);
    onPreparing?.(true);
    try {
      const photo = await preparePhotoUpload(chosen);
      if (
        photo &&
        isStorable(photo, safeImageUploadMimeTypes, maximumImageUploadBytes)
      ) {
        onPhoto(photo);
      } else {
        notify.error(copy[language]);
      }
    } catch (error) {
      if (!offerReload(error)) notify.error(copy[language]);
    } finally {
      setPreparing(false);
      onPreparing?.(false);
    }
  }

  return {
    preparing,
    open: () => inputRef.current?.click(),
    input: (
      <input
        ref={inputRef}
        type="file"
        accept={photoInputAccept}
        hidden
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          if (chosen) void prepare(chosen);
        }}
      />
    ),
  };
}
