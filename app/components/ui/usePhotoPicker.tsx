"use client";

import { Camera, Images } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { isAndroid } from "../../lib/deviceKind";
import { notify } from "../../lib/feedback";
import { offerReload } from "../../lib/missingPart";
import { photoInputAccept, preparePhotoUpload } from "../../lib/photoUpload";
import {
  isStorable,
  maximumImageUploadBytes,
  safeImageUploadMimeTypes,
} from "../../lib/storage";
import { useLanguage } from "../LanguageProvider";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { Stack } from "./Page";

const copy = {
  en: {
    unusable:
      "This photo could not be used. Choose a JPG, PNG, WebP or iPhone photo of up to 10 MB.",
    add: "Add a photo",
    take: "Take a photo",
    choose: "Choose from the gallery",
  },
  tr: {
    unusable:
      "Bu fotoğraf kullanılamadı. En fazla 10 MB büyüklüğünde bir JPG, PNG, WebP ya da iPhone fotoğrafı seçin.",
    add: "Fotoğraf ekle",
    take: "Fotoğraf çek",
    choose: "Galeriden seç",
  },
} as const;

/**
 * Opens the camera or the photo library and hands over photos that are ready
 * to be stored. Render `input` anywhere next to the button that calls `open`.
 * `onPreparing` lets the form around it wait for them.
 */
export function usePhotosPicker(
  onPhotos: (photos: File[]) => void,
  {
    most,
    onPreparing,
  }: {
    /** So many at once. */
    most: number;
    onPreparing?: (started: boolean) => void;
  },
) {
  const { language } = useLanguage();
  const c = copy[language];
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const [asking, setAsking] = useState(false);

  async function prepare(chosen: File[]) {
    setPreparing(true);
    onPreparing?.(true);
    const ready: File[] = [];
    try {
      for (const file of chosen) {
        const photo = await preparePhotoUpload(file);
        if (
          photo &&
          isStorable(photo, safeImageUploadMimeTypes, maximumImageUploadBytes)
        ) {
          ready.push(photo);
        } else {
          notify.error(c.unusable);
        }
      }
    } catch (error) {
      if (!offerReload(error)) notify.error(c.unusable);
    } finally {
      if (ready.length) onPhotos(ready);
      setPreparing(false);
      onPreparing?.(false);
    }
  }

  function take(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.target.files || [])].slice(0, most);
    event.target.value = "";
    if (chosen.length) void prepare(chosen);
  }

  return {
    preparing,
    open() {
      // Chrome shows an Android phone the gallery alone, without the camera.
      // An iPhone offers both by itself.
      if (isAndroid()) setAsking(true);
      else inputRef.current?.click();
    },
    input: (
      <>
        <input
          ref={inputRef}
          type="file"
          accept={photoInputAccept}
          multiple={most > 1}
          hidden
          onChange={take}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={take}
        />
        {asking ? (
          <Dialog size="small" title={c.add} onClose={() => setAsking(false)}>
            <Stack>
              <Button
                wide
                tone="primary"
                icon={Camera}
                onClick={() => {
                  cameraRef.current?.click();
                  setAsking(false);
                }}
              >
                {c.take}
              </Button>
              <Button
                wide
                icon={Images}
                onClick={() => {
                  inputRef.current?.click();
                  setAsking(false);
                }}
              >
                {c.choose}
              </Button>
            </Stack>
          </Dialog>
        ) : null}
      </>
    ),
  };
}

/** The same for a single photo. */
export function usePhotoPicker(
  onPhoto: (photo: File) => void,
  onPreparing?: (started: boolean) => void,
) {
  return usePhotosPicker(([photo]) => onPhoto(photo), { most: 1, onPreparing });
}
