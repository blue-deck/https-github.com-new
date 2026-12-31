"use client";

import { FormDialog } from "../../../../../components/FormDialog";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { Field } from "../../../../../components/ui/Form";
import {
  NewPhotos,
  type NewPhoto,
} from "../../../../../components/ui/NewPhotos";
import { memberApi } from "../../../../../lib/memberApi";
import { sendRecordPhotos } from "../../../../../lib/recordPhotos";
import { newRecordPhotos } from "../../../../../lib/yachtRecords";
import { maximumWorkNote } from "../../../../../lib/yachtWork";

const copy = {
  en: {
    title: "Finish the work",
    outcome: "What was done?",
    example: "Seal replaced, tested for an hour",
    photos: "How does it look now?",
    finish: "Finished",
    done: "Well done. The work is finished.",
  },
  tr: {
    title: "İşi bitir",
    outcome: "Ne yapıldı?",
    example: "Conta değişti, bir saat denendi",
    photos: "Şimdi nasıl görünüyor?",
    finish: "Bitti",
    done: "Elinize sağlık, iş bitti.",
  },
} as const;

/** The end of a work: what was done, and how it looks now. */
export function FinishWorkDialog({
  yachtId,
  workId,
  onClose,
  onDone,
}: {
  yachtId: string;
  workId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const c = copy[useLanguage().language];
  return (
    <FormDialog<{ outcome: string; photos: NewPhoto[] }>
      title={c.title}
      start={{ outcome: "", photos: [] }}
      send={async ({ outcome, photos }) => {
        // Whoever has no connection for the photos has not finished yet.
        const owner = { kind: "work", id: workId } as const;
        await sendRecordPhotos(yachtId, owner, photos, "after");
        await memberApi(`/api/yachts/${yachtId}/work/${workId}`, {
          method: "PATCH",
          body: { status: "done", outcome },
        });
        onDone();
      }}
      alwaysSend
      sendLabel={c.finish}
      done={c.done}
      onClose={onClose}
    >
      {({ form, set, disabled, onPreparing }) => (
        <>
          <Field label={c.outcome} optional>
            {(control) => (
              <textarea
                {...control}
                rows={3}
                value={form.outcome}
                placeholder={c.example}
                maxLength={maximumWorkNote}
                disabled={disabled}
                onChange={(event) => set("outcome", event.target.value)}
              />
            )}
          </Field>
          <NewPhotos
            label={c.photos}
            photos={form.photos}
            most={newRecordPhotos}
            disabled={disabled}
            onChange={(photos) => set("photos", photos)}
            onPreparing={onPreparing}
          />
        </>
      )}
    </FormDialog>
  );
}
