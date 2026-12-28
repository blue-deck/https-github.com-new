"use client";

import { ArrowUpToLine, Eye, EyeOff, Trash2 } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Fields, FormError } from "../../components/ui/Form";
import { ActionRow } from "../../components/ui/Page";
import { Photo } from "../../components/ui/Photo";
import { Note } from "../../components/ui/State";
import type { CrewPhoto, CrewPhotoChange } from "../../lib/crewPhotos";
import { confirmAction, notify } from "../../lib/feedback";
import { translatePhrase } from "../../lib/i18n";
import { memberApi, memberApiMessage } from "../../lib/memberApi";
import { steadyLink } from "../../lib/steadyLinks";
import styles from "./photos.module.css";

const copy = {
  en: {
    onProfile: "Everybody sees it on your profile.",
    inCv: "Only employers you apply to see it, with your CV.",
    show: "Show on profile",
    hide: "Take off profile",
    first: "Make first",
    remove: "Delete",
    full: "Your profile shows four photos already. Take one off first.",
    done: {
      show: "The photo is on your profile now.",
      hide: "The photo is only in your CV now.",
      first: "This photo comes first now.",
    },
    removeTitle: "Delete this photo?",
    removeText:
      "It disappears from your profile and your CV. This cannot be undone.",
    keep: "Keep",
    removed: "The photo was deleted.",
  },
  tr: {
    onProfile: "Profilinizde herkes görür.",
    inCv: "Yalnızca başvurduğunuz işverenler, CV’nizle birlikte görür.",
    show: "Profilde göster",
    hide: "Profilden kaldır",
    first: "Başa al",
    remove: "Sil",
    full: "Profilinizde zaten dört fotoğraf var. Önce birini kaldırın.",
    done: {
      show: "Fotoğraf artık profilinizde.",
      hide: "Fotoğraf artık yalnızca CV’nizde.",
      first: "Bu fotoğraf artık ilk sırada.",
    },
    removeTitle: "Bu fotoğraf silinsin mi?",
    removeText: "Profilinizden ve CV’nizden kalkar. Geri alınamaz.",
    keep: "Kalsın",
    removed: "Fotoğraf silindi.",
  },
} as const;

/** One photo in large, with everything that can be done with it. */
export function PhotoDialog({
  photo,
  label,
  first,
  full,
  onClose,
  onChanged,
}: {
  photo: CrewPhoto;
  label: string;
  /** The photo a visitor sees first. */
  first: boolean;
  /** No other photo fits on the profile. */
  full: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [busy, setBusy] = useState<CrewPhotoChange | "remove">();
  const [problem, setProblem] = useState("");
  const path = `/api/crew/photos/${photo.id}`;

  async function run(
    action: CrewPhotoChange | "remove",
    request: () => Promise<unknown>,
    done: string,
  ) {
    setProblem("");
    setBusy(action);
    try {
      await request();
      await onChanged();
      notify.success(done);
      onClose();
    } catch (error) {
      setProblem(translatePhrase(memberApiMessage(error), language));
      setBusy(undefined);
    }
  }

  const arrange = (change: CrewPhotoChange) =>
    run(
      change,
      () => memberApi(path, { method: "PATCH", body: { change } }),
      c.done[change],
    );

  async function remove() {
    const confirmed = await confirmAction({
      title: c.removeTitle,
      message: c.removeText,
      confirmLabel: c.remove,
      cancelLabel: c.keep,
      tone: "danger",
    });
    if (!confirmed) return;
    await run("remove", () => memberApi(path, { method: "DELETE" }), c.removed);
  }

  return (
    <Dialog
      title={label}
      description={photo.onProfile ? c.onProfile : c.inCv}
      busy={Boolean(busy)}
      onClose={onClose}
    >
      <Fields>
        <Photo
          className={styles.large}
          link={photo.url && steadyLink(photo.url)}
          alt={label}
        />
        {!photo.onProfile && full ? <Note tone="info">{c.full}</Note> : null}
        <ActionRow>
          {photo.onProfile ? (
            <>
              {!first ? (
                <Button
                  icon={ArrowUpToLine}
                  pending={busy === "first"}
                  disabled={Boolean(busy)}
                  onClick={() => void arrange("first")}
                >
                  {c.first}
                </Button>
              ) : null}
              <Button
                icon={EyeOff}
                pending={busy === "hide"}
                disabled={Boolean(busy)}
                onClick={() => void arrange("hide")}
              >
                {c.hide}
              </Button>
            </>
          ) : (
            <Button
              tone="primary"
              icon={Eye}
              pending={busy === "show"}
              disabled={Boolean(busy) || full}
              onClick={() => void arrange("show")}
            >
              {c.show}
            </Button>
          )}
          <Button
            tone="danger"
            icon={Trash2}
            pending={busy === "remove"}
            disabled={Boolean(busy)}
            onClick={() => void remove()}
          >
            {c.remove}
          </Button>
        </ActionRow>
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
