"use client";

import { Camera, ImageOff, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { failureText } from "../lib/failureText";
import { confirmAction, notify } from "../lib/feedback";
import { memberApi } from "../lib/memberApi";
import { photoFileLimit } from "../lib/photoFiles";
import { sendRecordPhotos } from "../lib/recordPhotos";
import type { WorkPhoto } from "../lib/yachtWork";
import { useLanguage } from "./LanguageProvider";
import { TextButton } from "./ui/Button";
import { Card, CardBody } from "./ui/Card";
import type { NewPhoto } from "./ui/NewPhotos";
import { Photo } from "./ui/Photo";
import { PhotoViewer } from "./ui/Photos";
import styles from "./ui/Photos.module.css";
import { Note } from "./ui/State";
import uiStyles from "./ui/ui.module.css";
import { usePhotosPicker } from "./ui/usePhotoPicker";

const copy = {
  en: {
    title: "Photos",
    add: "Add photo",
    sending: "Uploading…",
    after: "After",
    open: (place: number) => `Open photo ${place}`,
    failed: (count: number) =>
      count === 1
        ? "One photo has not been uploaded."
        : `${count} photos have not been uploaded.`,
    again: "Try again",
    giveUp: "Discard",
    unusable: "This photo could not be used. Choose another one.",
    remove: "Delete this photo?",
    removeText: "This cannot be undone.",
    removeConfirm: "Delete",
    keep: "Keep",
    removed: "Photo deleted.",
  },
  tr: {
    title: "Fotoğraflar",
    add: "Fotoğraf ekle",
    sending: "Yükleniyor…",
    after: "Sonrası",
    open: (place: number) => `${place}. fotoğrafı aç`,
    failed: (count: number) => `${count} fotoğraf yüklenemedi.`,
    again: "Yeniden dene",
    giveUp: "Vazgeç",
    unusable: "Bu fotoğraf kullanılamadı. Başka bir fotoğraf seçin.",
    remove: "Bu fotoğraf silinsin mi?",
    removeText: "Bu işlem geri alınamaz.",
    removeConfirm: "Sil",
    keep: "Kalsın",
    removed: "Fotoğraf silindi.",
  },
} as const;

/** The photos of a record. Everybody on board adds some. */
export function RecordPhotos({
  yachtId,
  workId,
  stage,
  photos,
  most,
  onChanged,
}: {
  yachtId: string;
  workId: string;
  stage: "before" | "after";
  photos: readonly WorkPhoto[];
  most: number;
  onChanged: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [open, setOpen] = useState<number | null>(null);
  /** Chosen here, and not stored yet. */
  const [waiting, setWaiting] = useState<NewPhoto[]>([]);
  const [sending, setSending] = useState(false);
  const picker = usePhotosPicker(
    (files) => {
      const usable = files.filter(({ size }) => size <= photoFileLimit);
      if (usable.length < files.length) notify.error(c.unusable);
      void send(usable.map((file) => ({ id: crypto.randomUUID(), file })));
    },
    { most: Math.min(6, Math.max(1, most - photos.length)) },
  );

  async function send(chosen: NewPhoto[]) {
    let left = chosen;
    setWaiting(left);
    setSending(true);
    try {
      while (left.length) {
        await sendRecordPhotos(yachtId, workId, left.slice(0, 1), stage);
        left = left.slice(1);
        setWaiting(left);
      }
    } catch (error) {
      notify.error(failureText(error, language));
    } finally {
      setSending(false);
      onChanged();
    }
  }

  async function remove(photo: WorkPhoto) {
    const confirmed = await confirmAction({
      title: c.remove,
      message: c.removeText,
      confirmLabel: c.removeConfirm,
      cancelLabel: c.keep,
    });
    if (!confirmed) return;
    try {
      await memberApi(`/api/yachts/${yachtId}/photos/${photo.id}`, {
        method: "DELETE",
      });
      notify.success(c.removed);
      setOpen(null);
      onChanged();
    } catch (error) {
      notify.error(failureText(error, language));
    }
  }

  const busy = sending || picker.preparing;
  return (
    <Card title={c.title}>
      <CardBody>
        {picker.input}
        <ul className={styles.grid}>
          {photos.map((photo, index) => (
            <li key={photo.id}>
              <button
                type="button"
                className={styles.photo}
                aria-label={c.open(index + 1)}
                aria-haspopup="dialog"
                onClick={() => setOpen(index)}
              >
                <Photo link={photo.link} size="medium" lazy>
                  <ImageOff aria-hidden />
                </Photo>
                {photo.stage === "after" ? (
                  <span className={styles.badge}>{c.after}</span>
                ) : null}
              </button>
            </li>
          ))}
          {photos.length < most ? (
            <li>
              <button
                type="button"
                className={styles.addToGrid}
                disabled={busy || waiting.length > 0}
                aria-busy={busy || undefined}
                onClick={picker.open}
              >
                {busy ? (
                  <LoaderCircle className={uiStyles.spinner} aria-hidden />
                ) : (
                  <Camera aria-hidden />
                )}
                {busy ? c.sending : c.add}
              </button>
            </li>
          ) : null}
        </ul>
        {waiting.length && !sending ? (
          <div className={styles.unsent}>
            <Note
              tone="warning"
              title={c.failed(waiting.length)}
              actions={
                <>
                  <TextButton onClick={() => void send(waiting)}>
                    {c.again}
                  </TextButton>
                  <TextButton tone="quiet" onClick={() => setWaiting([])}>
                    {c.giveUp}
                  </TextButton>
                </>
              }
            />
          </div>
        ) : null}
      </CardBody>
      {open !== null && photos.length ? (
        <PhotoViewer
          photos={photos.map((photo) => ({
            link: photo.link,
            label: photo.stage === "after" ? c.after : undefined,
            onDelete: photo.mayDelete ? () => void remove(photo) : undefined,
          }))}
          first={Math.min(open, photos.length - 1)}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Card>
  );
}
