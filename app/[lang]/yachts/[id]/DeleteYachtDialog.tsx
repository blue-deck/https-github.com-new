"use client";

import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field, Fields, FormError } from "../../../components/ui/Form";
import { memberApi, MemberApiError } from "../../../lib/memberApi";

const copy = {
  en: {
    title: "Delete this yacht?",
    text: "Its crew list, checklists, task photos and documents are deleted for everyone on board. This cannot be undone. The profiles of your crew stay.",
    label: (name: string) => `Type “${name}” to confirm`,
    cancel: "Keep yacht",
    confirm: "Delete yacht",
    mismatch: "The name does not match.",
    paused:
      "BlueDeck has paused your invitations, so a yacht cannot be deleted right now. Please contact us.",
    failed: "The yacht could not be deleted. Please try again.",
  },
  tr: {
    title: "Bu yat silinsin mi?",
    text: "Mürettebat listesi, kontrol listeleri, görev fotoğrafları ve belgeleri herkes için silinir. Bu işlem geri alınamaz. Ekibinizin kendi profilleri kalır.",
    label: (name: string) => `Onaylamak için “${name}” yazın`,
    cancel: "Yat kalsın",
    confirm: "Yatı sil",
    mismatch: "Yazdığınız ad eşleşmiyor.",
    paused:
      "BlueDeck davetlerinizi durdurdu, bu yüzden yat şu anda silinemez. Lütfen bizimle iletişime geçin.",
    failed: "Yat silinemedi. Lütfen tekrar deneyin.",
  },
} as const;

export function DeleteYachtDialog({
  yachtId,
  name,
  onClose,
  onDeleted,
}: {
  yachtId: string;
  name: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState("");
  const matches =
    typed.trim().toLocaleLowerCase("tr") ===
    name.trim().toLocaleLowerCase("tr");

  async function remove() {
    if (!matches) {
      setProblem(c.mismatch);
      return;
    }
    setProblem("");
    setDeleting(true);
    try {
      await memberApi(`/api/yachts/${yachtId}`, {
        method: "DELETE",
        // The name as it is saved: the check above allows for upper case.
        body: { confirmation: name },
      });
      onDeleted();
    } catch (error) {
      const code = error instanceof MemberApiError ? error.code : "";
      // Deleted by an earlier attempt whose answer never arrived.
      if (code === "not_found") return onDeleted();
      setDeleting(false);
      setProblem(
        code === "name_mismatch"
          ? c.mismatch
          : code === "yacht_paused"
            ? c.paused
            : c.failed,
      );
    }
  }

  return (
    <Dialog
      size="small"
      title={c.title}
      description={c.text}
      busy={deleting}
      onClose={onClose}
      onSubmit={() => void remove()}
      footer={
        <>
          <Button tone="quiet" onClick={onClose} disabled={deleting}>
            {c.cancel}
          </Button>
          <Button
            type="submit"
            tone="danger-solid"
            pending={deleting}
            disabled={!matches}
          >
            {c.confirm}
          </Button>
        </>
      }
    >
      <Fields>
        <Field label={c.label(name)}>
          {(control) => (
            <input
              {...control}
              value={typed}
              disabled={deleting}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) => setTyped(event.target.value)}
            />
          )}
        </Field>
        <FormError message={problem} />
      </Fields>
    </Dialog>
  );
}
