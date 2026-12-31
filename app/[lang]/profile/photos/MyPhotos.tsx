"use client";

import { Camera, ImagePlus } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { areas } from "../../../components/site/areas";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { Card, CardBody, CardHint } from "../../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { Photo } from "../../../components/ui/Photo";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { usePhotoPicker } from "../../../components/ui/usePhotoPicker";
import {
  cvPhotoLimit,
  type CrewPhoto,
  type CrewPhotos,
} from "../../../lib/crewPhotos";
import { crewPortfolioBucket } from "../../../lib/crewPortfolioStorage";
import { failureText } from "../../../lib/failureText";
import { notify } from "../../../lib/feedback";
import { memberApi, useMemberData } from "../../../lib/memberApi";
import { createSafeStoragePath } from "../../../lib/storage";
import { FileUploadError, useStoredFiles } from "../../../lib/storedFiles";
import { PhotoDialog } from "./PhotoDialog";
import styles from "./photos.module.css";

const copy = {
  en: {
    dashboard: "Dashboard",
    title: "My photos",
    text: "Up to four of them stand on your CV. Tap a photo to choose.",
    add: "Add photo",
    added: "Your photo was added.",
    onCv: "On your CV",
    onCvNone: "No photo stands on your CV yet.",
    notOnCv: "Not on your CV",
    notOnCvText: "Only you see these.",
    photo: (number: number) => `Photo ${number}`,
    lost: "Not available",
    emptyTitle: "No photos yet",
    emptyText: "Good photos of you at work make your CV stand out.",
    otherTitle: "Photos are for crew and captains",
    otherText: "With your account you run yachts.",
    galleryFull: "Your gallery is full. Delete a photo first.",
    uploadFailed: "The photo could not be uploaded. Please try again.",
  },
  tr: {
    dashboard: "Panel",
    title: "Fotoğraflarım",
    text: "CV’nizde en fazla dört fotoğraf yer alır. Seçmek için fotoğrafa dokunun.",
    add: "Fotoğraf ekle",
    added: "Fotoğrafınız eklendi.",
    onCv: "CV’nizde",
    onCvNone: "CV’nizde henüz fotoğraf yok.",
    notOnCv: "CV’nizde değil",
    notOnCvText: "Bunları yalnızca siz görürsünüz.",
    photo: (number: number) => `${number}. fotoğraf`,
    lost: "Görüntülenemiyor",
    emptyTitle: "Henüz fotoğraf yok",
    emptyText: "İş başında çekilmiş iyi fotoğraflar CV’nizi öne çıkarır.",
    otherTitle: "Fotoğraflar mürettebat ve kaptanlar içindir",
    otherText: "Bu hesapla yat yönetirsiniz.",
    galleryFull: "Galeriniz dolu. Önce bir fotoğraf silin.",
    uploadFailed: "Fotoğraf yüklenemedi. Lütfen yeniden deneyin.",
  },
} as const;

/** The photos of a crew member: which ones their CV shows, and in what order. */
export function MyPhotos() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, loading, reload } =
    useMemberData<CrewPhotos>("/api/crew/photos");
  const { store, send } = useStoredFiles(crewPortfolioBucket);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState("");
  const picker = usePhotoPicker((photo) => void add(photo));

  const photos = data?.photos || [];
  const onCv = photos.filter((photo) => photo.onCv);
  const others = photos.filter((photo) => !photo.onCv);
  const open = photos.find((photo) => photo.id === openId);

  async function add(photo: File) {
    if (!data) return;
    setAdding(true);
    try {
      const path = await store(
        photo,
        createSafeStoragePath(data.profileId, photo),
      );
      await send([path], () =>
        memberApi("/api/crew/photos", { method: "POST", body: { path } }),
      );
      await reload();
      notify.success(c.added);
    } catch (problem) {
      notify.error(
        problem instanceof FileUploadError
          ? problem.full
            ? c.galleryFull
            : c.uploadFailed
          : failureText(problem, language),
      );
    } finally {
      setAdding(false);
    }
  }

  const addButton = (
    <Button
      tone="primary"
      icon={ImagePlus}
      pending={adding || picker.preparing}
      onClick={picker.open}
    >
      {c.add}
    </Button>
  );
  const group = (list: CrewPhoto[]) => (
    <PhotoGrid
      photos={list}
      label={(photo) => c.photo(photos.indexOf(photo) + 1)}
      lost={c.lost}
      onOpen={setOpenId}
    />
  );

  return (
    <Page width="narrow" busy={loading}>
      <PageHeader
        title={c.title}
        description={photos.length ? c.text : undefined}
        back={{ href: areas.profile.href, label: areas.profile[language] }}
        actions={photos.length ? addButton : null}
      />
      {picker.input}
      {!data ? (
        error?.code === "crew_only" ? (
          <EmptyState
            icon={Camera}
            title={c.otherTitle}
            action={
              <ButtonLink href="/dashboard" tone="primary">
                {c.dashboard}
              </ButtonLink>
            }
          >
            {c.otherText}
          </EmptyState>
        ) : error ? (
          <ErrorState
            message={failureText(error, language)}
            onRetry={() => void reload()}
          />
        ) : (
          <Loading />
        )
      ) : !photos.length ? (
        <EmptyState icon={Camera} title={c.emptyTitle} action={addButton}>
          {c.emptyText}
        </EmptyState>
      ) : (
        <Stack>
          <Card
            title={c.onCv}
            actions={
              <span className={styles.count}>
                {onCv.length} / {cvPhotoLimit}
              </span>
            }
          >
            <CardBody>
              {onCv.length ? group(onCv) : <CardHint>{c.onCvNone}</CardHint>}
            </CardBody>
          </Card>
          {others.length ? (
            <Card title={c.notOnCv}>
              <CardBody>
                {group(others)}
                <CardHint>{c.notOnCvText}</CardHint>
              </CardBody>
            </Card>
          ) : null}
        </Stack>
      )}
      {open ? (
        <PhotoDialog
          photo={open}
          label={c.photo(photos.indexOf(open) + 1)}
          first={open.id === onCv[0]?.id}
          full={onCv.length >= cvPhotoLimit}
          onClose={() => setOpenId("")}
          onChanged={reload}
        />
      ) : null}
    </Page>
  );
}

function PhotoGrid({
  photos,
  label,
  lost,
  onOpen,
}: {
  photos: CrewPhoto[];
  label: (photo: CrewPhoto) => string;
  lost: string;
  onOpen: (id: string) => void;
}) {
  return (
    <ul className={styles.grid}>
      {photos.map((photo) => (
        <li key={photo.id}>
          <button
            type="button"
            className={styles.photo}
            aria-label={label(photo)}
            onClick={() => onOpen(photo.id)}
          >
            <Photo link={photo.url} size="medium" lazy>
              <span>{lost}</span>
            </Photo>
          </button>
        </li>
      ))}
    </ul>
  );
}
