"use client";

import { useState } from "react";
import { FormDialog, textsFor } from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { PersonField } from "../../../../components/PersonField";
import { Combobox } from "../../../../components/ui/Combobox";
import { Field, FieldPair } from "../../../../components/ui/Form";
import { NumberInput } from "../../../../components/ui/NumberInput";
import {
  readyServices,
  serviceLabel,
  serviceTitleFrom,
} from "../../../../lib/careTexts";
import { memberApi } from "../../../../lib/memberApi";
import { numberFrom, numberText } from "../../../../lib/numbers";
import { searchText } from "../../../../lib/searchText";
import {
  maximumHoursBetween,
  maximumMonthsBetween,
  type Equipment,
  type Service,
} from "../../../../lib/yachtCare";
import type { CareHelp } from "./EquipmentDialog";

const copy = {
  en: {
    add: "Plan a service",
    edit: "Edit the plan",
    title: "What has to be done?",
    titleExample: "Engine oil and filter",
    titleMissing: "Say what has to be done.",
    months: "Every … months",
    monthsUnit: "months",
    hours: "Every … hours",
    hoursUnit: "hours",
    whichever: "With both, whichever comes first counts.",
    intervalMissing: "Say how often, by months or by hours.",
    monthsWrong: "Enter whole months, up to 240.",
    hoursWrong: "Enter whole hours, up to 50,000.",
    last: "Last done on",
    lastHours: "At how many hours?",
    details: "How it is done",
    detailsExample: "15W-40, 12 litres; filter 3582732",
    added: "Service planned.",
    saved: "Saved.",
    remove: "Delete this plan?",
    removeText:
      "What was already done stays in the history. BlueDeck no longer reminds you of it.",
    removed: "Plan deleted.",
  },
  tr: {
    add: "Bakım planla",
    edit: "Planı düzenle",
    title: "Ne yapılacak?",
    titleExample: "Motor yağı ve filtresi",
    titleMissing: "Ne yapılacağını yazın.",
    months: "Kaç ayda bir?",
    monthsUnit: "ay",
    hours: "Kaç saatte bir?",
    hoursUnit: "saat",
    whichever: "İkisini de yazarsanız önce hangisi gelirse o geçerlidir.",
    intervalMissing: "Ne sıklıkta yapılacağını ay ya da saat olarak yazın.",
    monthsWrong: "Tam ay yazın, en fazla 240.",
    hoursWrong: "Tam saat yazın, en fazla 50.000.",
    last: "En son yapıldığı gün",
    lastHours: "O gün saat kaçtı?",
    details: "Nasıl yapılır?",
    detailsExample: "15W-40, 12 litre; filtre 3582732",
    added: "Bakım planlandı.",
    saved: "Kaydedildi.",
    remove: "Bu plan silinsin mi?",
    removeText:
      "Yapılan bakımlar geçmişte kalır. BlueDeck artık bu bakımı hatırlatmaz.",
    removed: "Plan silindi.",
  },
} as const;

type ServiceForm = {
  title: string;
  everyMonths: string;
  everyHours: string;
  lastDoneOn: string;
  lastDoneHours: string;
  personId: string;
  details: string;
};

/** Something that has to be done to a machine again and again. */
export function ServiceDialog({
  help: { yachtId, me, people },
  machine,
  service,
  onClose,
  onSaved,
  onDeleted,
}: {
  help: CareHelp;
  machine: Pick<Equipment, "id" | "kind" | "hours">;
  service?: Service;
  onClose: () => void;
  onSaved: () => void;
  onDeleted?: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [id] = useState(() => service?.id || crypto.randomUUID());
  const address = `/api/yachts/${yachtId}/records/service`;
  const hasMeter = machine.hours !== null;
  const read = (text: string, most: number) => {
    const value = numberFrom(text, language);
    return value === null || (Number.isInteger(value) && value! <= most)
      ? value
      : undefined;
  };

  return (
    <FormDialog<ServiceForm>
      title={service ? c.edit : c.add}
      start={{
        title: serviceLabel(service?.title || "", language),
        everyMonths: numberText(service?.everyMonths ?? null, language),
        everyHours: numberText(service?.everyHours ?? null, language),
        lastDoneOn: service?.lastDoneOn || "",
        lastDoneHours: numberText(service?.lastDoneHours ?? null, language),
        personId: service?.personId || "",
        details: service?.details || "",
      }}
      check={(form) => {
        const months = read(form.everyMonths, maximumMonthsBetween);
        const hours = read(form.everyHours, maximumHoursBetween);
        const none = !months && !hours;
        const last = numberFrom(form.lastDoneHours, language);
        return textsFor(
          [
            form.title.trim() ? "" : "title",
            months === undefined || months === 0 || none ? "everyMonths" : "",
            hours === undefined || hours === 0 ? "everyHours" : "",
            last === undefined ? "lastDoneHours" : "",
          ].filter(Boolean),
          {
            title: c.titleMissing,
            everyMonths: months === null ? c.intervalMissing : c.monthsWrong,
            everyHours: c.hoursWrong,
          },
        );
      }}
      send={async (form, changed) => {
        const fields: Partial<ServiceForm> = service ? changed : form;
        const body = {
          ...fields,
          ...("title" in fields ? { title: serviceTitleFrom(form.title) } : {}),
          ...Object.fromEntries(
            (["everyMonths", "everyHours", "lastDoneHours"] as const)
              .filter((name) => name in fields)
              .map((name) => [name, numberFrom(form[name], language)]),
          ),
        };
        await (service
          ? memberApi(`${address}/${id}`, { method: "PATCH", body })
          : memberApi(address, {
              method: "POST",
              body: { ...body, id, equipmentId: machine.id },
            }));
        onSaved();
      }}
      done={service ? c.saved : c.added}
      removal={
        service?.mayDelete && onDeleted
          ? {
              title: c.remove,
              text: c.removeText,
              done: c.removed,
              send: async () => {
                await memberApi(`${address}/${id}`, { method: "DELETE" });
                onDeleted();
              },
            }
          : undefined
      }
      onClose={onClose}
    >
      {({ form, set, problem, disabled }) => {
        const wanted = searchText(form.title);
        const ideas = readyServices[machine.kind].filter((ready) => {
          const label = searchText(ready[language]);
          return label.includes(wanted) && label !== wanted;
        });
        return (
          <>
            <Field label={c.title} error={problem("title")}>
              {(control) => (
                <Combobox
                  control={control}
                  value={form.title}
                  placeholder={c.titleExample}
                  maxLength={160}
                  disabled={disabled}
                  options={ideas.map((ready) => ({
                    key: ready.en,
                    label: ready[language],
                  }))}
                  onType={(title) => set("title", title)}
                  onSelect={(index) => {
                    const { months, hours, [language]: title } = ideas[index];
                    set("title", title);
                    if (!form.everyMonths && !form.everyHours) {
                      set("everyMonths", numberText(months ?? null, language));
                      if (hasMeter) {
                        set("everyHours", numberText(hours ?? null, language));
                      }
                    }
                  }}
                />
              )}
            </Field>
            <FieldPair short>
              <Field
                label={c.months}
                hint={hasMeter ? c.whichever : undefined}
                error={problem("everyMonths")}
              >
                {(control) => (
                  <NumberInput
                    control={control}
                    value={form.everyMonths}
                    unit={c.monthsUnit}
                    whole
                    disabled={disabled}
                    onChange={(months) => set("everyMonths", months)}
                  />
                )}
              </Field>
              {hasMeter ? (
                <Field label={c.hours} error={problem("everyHours")}>
                  {(control) => (
                    <NumberInput
                      control={control}
                      value={form.everyHours}
                      unit={c.hoursUnit}
                      whole
                      disabled={disabled}
                      onChange={(hours) => set("everyHours", hours)}
                    />
                  )}
                </Field>
              ) : null}
            </FieldPair>
            <FieldPair short={hasMeter}>
              <Field label={c.last} optional={!hasMeter}>
                {(control) => (
                  <input
                    {...control}
                    type="date"
                    value={form.lastDoneOn}
                    disabled={disabled}
                    onChange={(event) => set("lastDoneOn", event.target.value)}
                  />
                )}
              </Field>
              {hasMeter ? (
                <Field label={c.lastHours} error={problem("lastDoneHours")}>
                  {(control) => (
                    <NumberInput
                      control={control}
                      value={form.lastDoneHours}
                      unit={c.hoursUnit}
                      disabled={disabled}
                      onChange={(hours) => set("lastDoneHours", hours)}
                    />
                  )}
                </Field>
              ) : null}
            </FieldPair>
            <PersonField
              value={form.personId}
              people={people}
              me={me.profileId}
              disabled={disabled}
              onChange={(personId) => set("personId", personId)}
            />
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
          </>
        );
      }}
    </FormDialog>
  );
}
