"use client";

import { Bookmark } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAccountAccess } from "../lib/accountAccess";
import { notify } from "../lib/feedback";
import { translatePhrase } from "../lib/i18n";
import { memberApi, memberApiMessage, useMemberData } from "../lib/memberApi";
import type { SavedCrewList, SavedJobList } from "../lib/savedLists";
import { useLanguage } from "./LanguageProvider";
import { Button, IconButton, TextButton } from "./ui/Button";

const copy = {
  en: {
    save: "Save",
    saved: "Saved",
    remove: "Remove from saved",
    jobsDone: "Saved. You find it under My applications.",
    crewDone: "Added to your saved crew.",
  },
  tr: {
    save: "Kaydet",
    saved: "Kaydedildi",
    remove: "Kayıtlılardan çıkar",
    jobsDone: "Kaydedildi. Başvurularım sayfasında bulabilirsiniz.",
    crewDone: "Kaydettiğiniz mürettebata eklendi.",
  },
};

type Target = { kind: "jobs" | "crew"; id: string; page: string };

/**
 * Whether something is on the member's own list, and how to change that.
 * `usable` is false for accounts that have no such list.
 */
function useSaved({ kind, id, page }: Target) {
  const router = useRouter();
  const account = useAccountAccess();
  const { language } = useLanguage();
  const jobs = kind === "jobs";
  const usable = jobs
    ? account.capabilities?.canApplyToJobs === true
    : account.capabilities?.canManageYachts === true;
  const list = useMemberData<Partial<SavedJobList & SavedCrewList>>(
    usable ? (jobs ? "/api/jobs/saved" : "/api/find-crew/saved") : null,
  );
  // What was just tapped counts until the list has been loaded again.
  const [tapped, setTapped] = useState<boolean | null>(null);
  const listed = jobs
    ? list.data?.jobs?.some((entry) => entry.job.id === id)
    : list.data?.crew?.some((entry) => entry.crewId === id);
  const saved = tapped ?? listed ?? false;

  async function toggle() {
    if (!usable) {
      router.push(`/login?next=${encodeURIComponent(page)}`);
      return;
    }
    const next = !saved;
    setTapped(next);
    try {
      await memberApi(
        jobs ? `/api/jobs/${id}/saved` : `/api/find-crew/${id}/saved`,
        { method: next ? "PUT" : "DELETE" },
      );
      if (next) {
        notify.success(copy[language][jobs ? "jobsDone" : "crewDone"]);
      }
      await list.reload();
    } catch (error) {
      notify.error(translatePhrase(memberApiMessage(error), language));
    } finally {
      setTapped(null);
    }
  }

  return {
    saved,
    toggle,
    busy: tapped !== null,
    usable,
    signedOut: account.status === "signed-out",
  };
}

/**
 * Keeps a job post or a crew member for later: a button with its state, only
 * its picture on a card, or a text that takes something off the list again.
 */
export function SaveButton({
  look = "button",
  ...target
}: Target & { look?: "button" | "icon" | "text" }) {
  const c = copy[useLanguage().language];
  const { saved, toggle, busy, usable, signedOut } = useSaved(target);
  if (!usable && !signedOut) return null;
  const props = {
    disabled: busy,
    onClick: () => void toggle(),
  };
  const pressed = usable ? saved : undefined;
  if (look === "icon") {
    return (
      <IconButton
        {...props}
        icon={Bookmark}
        label={saved ? c.remove : c.save}
        outlined
        aria-pressed={pressed}
      />
    );
  }
  if (look === "text") {
    return <TextButton {...props}>{saved ? c.remove : c.save}</TextButton>;
  }
  return (
    <Button {...props} icon={Bookmark} aria-pressed={pressed}>
      {saved ? c.saved : c.save}
    </Button>
  );
}
