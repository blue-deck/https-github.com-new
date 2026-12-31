"use client";

import { useState } from "react";
import { FormDialog, textsFor } from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Field, FieldPair } from "../../../../components/ui/Form";
import { NewPhotos, type NewPhoto } from "../../../../components/ui/NewPhotos";
import { NumberInput } from "../../../../components/ui/NumberInput";
import { serviceLabel, serviceTitleFrom } from "../../../../lib/careTexts";
import { localDay } from "../../../../lib/checklists";
import { memberApi } from "../../../../lib/memberApi";
import { useRecordSaver } from "../../../../lib/useRecordSaver";
import { numberFrom, numberText } from "../../../../lib/numbers";
import { sendRecordPhotos } from "../../../../lib/recordPhotos";
import {
  maximumHours,
  type Equipment,
  type Service,
  type ServiceRecord,
} from "../../../../lib/yachtCare";
import { newRecordPhotos } from "../../../../lib/yachtRecords";

const copy = {
  en: {
    done: "Service done",
    edit: "Edit",
    title: "What was done?",
    titleExample: "Fuel pump replaced",
    titleMissing: "Say what was done.",
    day: "When?",
    dayMissing: "Choose the day.",
    dayLate: "This day has not come yet.",
    hours: "Running hours",
    unit: "hours",
    hoursWrong: "Enter what the hour meter showed.",
    worker: "Who did it?",
    workerExample: "Name of the person or the workshop",
    details: "Notes",
    detailsExample: "Oil 15W-40, 12 litres. Filter 3582732.",
    photos: "Photos",
    send: "Done",
    added: "Well done. The service is written down.",
    saved: "Saved.",
    remove: "Delete this entry?",
    removeText: "Its photos are deleted as well. This cannot be undone.",
    removed: "Entry deleted.",
  },
  tr: {
    done: "Bakım yapıldı",
    edit: "Düzenle",
    title: "Ne yapıldı?",
    titleExample: "Yakıt pompası değişti",
    titleMissing: "Ne yapıldığını yazın.",
    day: "Ne zaman?",
    dayMissing: "Günü seçin.",
    dayLate: "Bu gün henüz gelmedi.",
    hours: "Çalışma saati",
    unit: "saat",
    hoursWrong: "Saat sayacında yazan değeri yazın.",
    worker: "Kim yaptı?",
    workerExample: "Kişinin ya da servisin adı",
    details: "Notlar",
    detailsExample: "Yağ 15W-40, 12 litre. Filtre 3582732.",
    photos: "Fotoğraflar",
    send: "Yapıldı",
    added: "Elinize sağlık, bakım kaydedildi.",
    saved: "Kaydedildi.",
    remove: "Bu kayıt silinsin mi?",
    removeText: "Fotoğrafları da silinir. Bu işlem geri alınamaz.",
    removed: "Kayıt silindi.",
  },
} as const;

type DoneForm = {
  title: string;
  doneOn: string;
  hours: string;
  worker: string;
  details: string;
  photos: NewPhoto[];
};

/**
 * Writes down what was done to a machine: a planned service, something else,
 * or a correction of what is there.
 */
export function ServiceDoneDialog({
  yachtId,
  machine,
  service,
  record,
  onClose,
  onSaved,
}: {
  yachtId: string;
  machine: Pick<Equipment, "id" | "hours">;
  service?: Service;
  record?: ServiceRecord;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [id] = useState(() => record?.id || crypto.randomUUID());
  const address = `/api/yachts/${yachtId}/records/service-record`;
  const { save } = useRecordSaver();
  const hasMeter = machine.hours !== null;
  const isPlanned = Boolean(service && !record);

  return (
    <FormDialog<DoneForm>
      title={record ? c.edit : c.done}
      description={
        service && !record ? serviceLabel(service.title, language) : undefined
      }
      start={{
        title: serviceLabel(record?.title || service?.title || "", language),
        doneOn: record?.doneOn || localDay(),
        hours: numberText(record ? record.hours : machine.hours, language),
        worker: record?.worker || "",
        details: record?.details || "",
        photos: [],
      }}
      check={({ title, doneOn, hours }) => {
        const shown = numberFrom(hours, language);
        const needsHours = hasMeter && Boolean(service?.everyHours);
        return textsFor(
          [
            title.trim() ? "" : "title",
            doneOn && doneOn <= localDay() ? "" : "doneOn",
            shown === undefined ||
            (shown || 0) > maximumHours ||
            (needsHours && shown === null)
              ? "hours"
              : "",
          ].filter(Boolean),
          {
            title: c.titleMissing,
            doneOn: doneOn ? c.dayLate : c.dayMissing,
            hours: c.hoursWrong,
          },
        );
      }}
      send={async (form, changed) => {
        const { photos, ...fields } = record ? changed : form;
        const body = {
          ...fields,
          ...("title" in fields ? { title: serviceTitleFrom(form.title) } : {}),
          ...("hours" in fields
            ? { hours: numberFrom(form.hours, language) }
            : {}),
        };
        if (record) {
          await memberApi(`${address}/${id}`, { method: "PATCH", body });
        } else {
          await save(address, id, {
            ...body,
            equipmentId: machine.id,
            serviceId: service?.id || null,
          });
          const owner = { kind: "service-record", id } as const;
          await sendRecordPhotos(yachtId, owner, photos || []);
        }
        onSaved();
      }}
      alwaysSend={!record}
      sendLabel={record ? undefined : c.send}
      done={record ? c.saved : c.added}
      removal={
        record?.mayDelete
          ? {
              title: c.remove,
              text: c.removeText,
              done: c.removed,
              send: async () => {
                await memberApi(`${address}/${id}`, { method: "DELETE" });
                onSaved();
              },
            }
          : undefined
      }
      onClose={onClose}
    >
      {({ form, set, problem, disabled, onPreparing }) => (
        <>
          {isPlanned ? null : (
            <Field label={c.title} error={problem("title")}>
              {(control) => (
                <input
                  {...control}
                  value={form.title}
                  placeholder={c.titleExample}
                  maxLength={160}
                  disabled={disabled}
                  autoComplete="off"
                  enterKeyHint="done"
                  onChange={(event) => set("title", event.target.value)}
                />
              )}
            </Field>
          )}
          <FieldPair short={hasMeter}>
            <Field label={c.day} error={problem("doneOn")}>
              {(control) => (
                <input
                  {...control}
                  type="date"
                  value={form.doneOn}
                  max={localDay()}
                  disabled={disabled}
                  onChange={(event) => set("doneOn", event.target.value)}
                />
              )}
            </Field>
            {hasMeter ? (
              <Field label={c.hours} error={problem("hours")}>
                {(control) => (
                  <NumberInput
                    control={control}
                    value={form.hours}
                    unit={c.unit}
                    disabled={disabled}
                    onChange={(hours) => set("hours", hours)}
                  />
                )}
              </Field>
            ) : null}
          </FieldPair>
          <Field label={c.worker} optional>
            {(control) => (
              <input
                {...control}
                value={form.worker}
                placeholder={c.workerExample}
                maxLength={120}
                disabled={disabled}
                onChange={(event) => set("worker", event.target.value)}
              />
            )}
          </Field>
          <Field label={c.details} optional>
            {(control) => (
              <textarea
                {...control}
                rows={3}
                value={form.details}
                placeholder={c.detailsExample}
                maxLength={4000}
                disabled={disabled}
                onChange={(event) => set("details", event.target.value)}
              />
            )}
          </Field>
          {record ? null : (
            <NewPhotos
              label={c.photos}
              photos={form.photos}
              most={newRecordPhotos}
              disabled={disabled}
              onChange={(photos) => set("photos", photos)}
              onPreparing={onPreparing}
            />
          )}
        </>
      )}
    </FormDialog>
  );
}
