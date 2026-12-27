"use client";

import { Camera, ImagePlus } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../components/LanguageProvider";
import { Button, ButtonLink } from "../components/ui/Button";
import { Card, CardBody, CardHint } from "../components/ui/Card";
import { Page, PageHeader, Stack } from "../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../components/ui/State";
import { usePhotoPicker } from "../components/ui/usePhotoPicker";
import {
  profilePhotoLimit,
  type CrewPhoto,
  type CrewPhotos,
} from "../lib/crewPhotos";
import { crewPortfolioBucket } from "../lib/crewPortfolioStorage";
import { notify } from "../lib/feedback";
import { translatePhrase } from "../lib/i18n";
import { memberApi, memberApiMessage, useMemberData } from "../lib/memberApi";
import { steadyLink } from "../lib/steadyLinks";
import { createSafeStoragePath } from "../lib/storage";
import { FileUploadError, useStoredFiles } from "../lib/storedFiles";
import { PhotoDialog } from "./PhotoDialog";
import styles from "./photos.module.css";

const copy = {
  en: {
    dashboard: "Dashboard",
    title: "My photos",
    text: "Up to four photos are shown on your profile. Tap a photo to choose.",
    add: "Add photo",
    added: "Your photo was added.",
    onProfile: "On your profile",
    onProfileNone: "No photo is shown on your profile yet.",
    inCv: "Only in your CV",
    inCvText: "Employers you apply to see these together with your CV.",
    photo: (number: number) => `Photo ${number}`,
    lost: "Not available",
    emptyTitle: "No photos yet",
    emptyText: "Good photos of you at work make your profile stand out.",
    otherTitle: "Photos are for crew and captains",
    otherText: "With your account you run yachts and post jobs.",
    galleryFull: "Your gallery is full. Delete a photo first.",
    uploadFailed: "The photo could not be uploaded. Please try again.",
  },
  tr: {
    dashboard: "Panel",
    title: "Fotoğraflarım",
    text: "Profilinizde en fazla dört fotoğraf görünür. Seçmek için fotoğrafa dokunun.",
    add: "Fotoğraf ekle",
    added: "Fotoğrafınız eklendi.",
    onProfile: "Profilinizde",
    onProfileNone: "Profilinizde henüz fotoğraf yok.",
    inCv: "Yalnızca CV’nizde",
    inCvText: "Bunları, başvurduğunuz işverenler CV’nizle birlikte görür.",
    photo: (number: number) => `${number}. fotoğraf`,
    lost: "Görüntülenemiyor",
    emptyTitle: "Henüz fotoğraf yok",
    emptyText: "İş başında çekilmiş iyi fotoğraflar profilinizi öne çıkarır.",
    otherTitle: "Fotoğraflar mürettebat ve kaptanlar içindir",
    otherText: "Bu hesapla yat yönetir, ilan verirsiniz.",
    galleryFull: "Galeriniz dolu. Önce bir fotoğraf silin.",
    uploadFailed: "Fotoğraf yüklenemedi. Lütfen yeniden deneyin.",
  },
} as const;

/** The photos of a crew member: which ones everybody sees, and in what order. */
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
  const onProfile = photos.filter((photo) => photo.onProfile);
  const inCv = photos.filter((photo) => !photo.onProfile);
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
          : translatePhrase(memberApiMessage(problem), language),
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
        back={{ href: "/dashboard", label: c.dashboard }}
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
            message={translatePhrase(memberApiMessage(error), language)}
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
            title={c.onProfile}
            actions={
              <span className={styles.count}>
                {onProfile.length} / {profilePhotoLimit}
              </span>
            }
          >
            <CardBody>
              {onProfile.length ? (
                group(onProfile)
              ) : (
                <CardHint>{c.onProfileNone}</CardHint>
              )}
            </CardBody>
          </Card>
          {inCv.length ? (
            <Card title={c.inCv}>
              <CardBody>
                {group(inCv)}
                <CardHint>{c.inCvText}</CardHint>
              </CardBody>
            </Card>
          ) : null}
        </Stack>
      )}
      {open ? (
        <PhotoDialog
          photo={open}
          label={c.photo(photos.indexOf(open) + 1)}
          first={open.id === onProfile[0]?.id}
          full={onProfile.length >= profilePhotoLimit}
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
            {photo.url ? (
              <img
                src={steadyLink(photo.url)}
                alt=""
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span>{lost}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
