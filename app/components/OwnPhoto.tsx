"use client";

import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { useImperativeHandle, useState, type Ref } from "react";
import { accountAddress } from "../lib/accountAccess";
import type { AccountPerson } from "../lib/accountCapabilities";
import { crewPortfolioBucket } from "../lib/crewPortfolioStorage";
import { crewProfileAddress } from "../lib/crewProfile";
import { notify } from "../lib/feedback";
import { translatePhrase } from "../lib/i18n";
import {
  changeMemberData,
  memberApi,
  memberApiMessage,
  refreshMemberData,
} from "../lib/memberApi";
import { createSafeStoragePath } from "../lib/storage";
import { FileUploadError, useStoredFiles } from "../lib/storedFiles";
import { useLanguage } from "./LanguageProvider";
import styles from "./OwnPhoto.module.css";
import { PersonPhoto } from "./PersonPhoto";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { Photo } from "./ui/Photo";
import { usePhotoPicker } from "./ui/usePhotoPicker";

const copy = {
  en: {
    add: "Add your photo",
    open: "Your photo",
    onProfile: "Shown on your profile, in Find Crew and in your applications.",
    forYou: "Only you see it, here and in the menu.",
    change: "Change",
    remove: "Remove",
    saved: "Your photo was saved.",
    removed: "Your photo was removed.",
    full: "There is no room for another photo. Delete one first.",
    failed: "The photo could not be uploaded. Please try again.",
  },
  tr: {
    add: "Fotoğrafınızı ekleyin",
    open: "Fotoğrafınız",
    onProfile:
      "Profilinizde, Mürettebat Bul’da ve başvurularınızda bu fotoğraf görünür.",
    forYou: "Yalnızca siz görürsünüz; burada ve menüde.",
    change: "Değiştir",
    remove: "Kaldır",
    saved: "Fotoğrafınız kaydedildi.",
    removed: "Fotoğrafınız kaldırıldı.",
    full: "Başka fotoğraf için yer yok. Önce bir fotoğraf silin.",
    failed: "Fotoğraf yüklenemedi. Lütfen yeniden deneyin.",
  },
} as const;

const address = "/api/account/photo";

export type OwnPhotoHandle = { open: () => void };

/**
 * The one photo of a member. Without a photo a tap opens the camera or the
 * library at once, otherwise it shows the photo and what can be done with it.
 */
export function OwnPhoto({
  ref,
  userId,
  person,
  onProfile,
}: {
  /** Does from elsewhere on the page what a tap on the photo does. */
  ref?: Ref<OwnPhotoHandle>;
  userId: string;
  person: AccountPerson;
  /** False for accounts that have no profile in Find Crew. */
  onProfile: boolean;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { store, send } = useStoredFiles(crewPortfolioBucket);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"change" | "remove">();
  const picker = usePhotoPicker((photo) => void change(photo));
  const working = Boolean(busy) || picker.preparing;

  function tap() {
    if (person.photo) setOpen(true);
    else picker.open();
  }
  useImperativeHandle(ref, () => ({ open: tap }));

  async function run(
    action: "change" | "remove",
    request: () => Promise<{ photo: string }>,
    done: string,
  ) {
    setBusy(action);
    try {
      const { photo } = await request();
      changeMemberData<AccountPerson>(accountAddress, (current) => ({
        ...current,
        photo,
      }));
      refreshMemberData(crewProfileAddress);
      setOpen(false);
      notify.success(done);
    } catch (problem) {
      notify.error(
        problem instanceof FileUploadError
          ? problem.full
            ? c.full
            : c.failed
          : translatePhrase(memberApiMessage(problem), language),
      );
    } finally {
      setBusy(undefined);
    }
  }

  const change = (photo: File) =>
    run(
      "change",
      async () => {
        const path = await store(
          photo,
          createSafeStoragePath(userId, photo, "dashboard"),
        );
        return send([path], () =>
          memberApi(address, { method: "PUT", body: { path } }),
        );
      },
      c.saved,
    );
  const remove = () =>
    run("remove", () => memberApi(address, { method: "DELETE" }), c.removed);

  return (
    <>
      <button
        type="button"
        className={styles.photo}
        aria-label={person.photo ? c.open : c.add}
        aria-busy={working || undefined}
        disabled={working}
        onClick={tap}
        data-i18n-ignore
      >
        <PersonPhoto person={person} />
        <span className={styles.badge}>
          {person.photo ? <Camera aria-hidden /> : <ImagePlus aria-hidden />}
        </span>
      </button>
      {picker.input}
      {open ? (
        <Dialog
          title={c.open}
          description={onProfile ? c.onProfile : c.forYou}
          size="small"
          busy={working}
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button
                tone="danger"
                icon={Trash2}
                pending={busy === "remove"}
                disabled={working}
                onClick={() => void remove()}
              >
                {c.remove}
              </Button>
              <Button
                tone="primary"
                icon={ImagePlus}
                pending={busy === "change" || picker.preparing}
                disabled={working}
                onClick={picker.open}
              >
                {c.change}
              </Button>
            </>
          }
        >
          <Photo
            className={styles.large}
            link={person.photo}
            size="medium"
            alt={c.open}
          />
        </Dialog>
      ) : null}
    </>
  );
}
