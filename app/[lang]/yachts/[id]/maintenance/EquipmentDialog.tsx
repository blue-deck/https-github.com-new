"use client";

import { useState } from "react";
import { FormDialog, textsFor } from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { PlaceField } from "../../../../components/PlaceField";
import { Choices } from "../../../../components/ui/Choices";
import { Field, FieldPair, MoreFields } from "../../../../components/ui/Form";
import { NumberInput } from "../../../../components/ui/NumberInput";
import {
  equipmentKindLabels,
  intervalText,
  readyServices,
} from "../../../../lib/careTexts";
import { localDay } from "../../../../lib/checklists";
import { memberApi, MemberApiError } from "../../../../lib/memberApi";
import { useRecordSaver } from "../../../../lib/useRecordSaver";
import { numberFrom, numberText } from "../../../../lib/numbers";
import {
  equipmentKinds,
  kindsWithHours,
  maximumHours,
  type Equipment,
  type EquipmentKind,
} from "../../../../lib/yachtCare";
import { placeFrom, placeLabel } from "../../../../lib/yachtPlaces";

const copy = {
  en: {
    add: "Add equipment",
    edit: "Edit",
    kind: "What is it?",
    choose: "Choose",
    name: "Name",
    nameExample: "Main engine, starboard",
    nameMissing: "Give it a name.",
    kindMissing: "Choose what it is.",
    hours: "Running hours",
    unit: "hours",
    hoursHint: "What the hour meter shows. Leave it empty if there is none.",
    hoursWrong: "Enter a number, such as 1240.5.",
    ready: "What should BlueDeck keep an eye on?",
    readyHint:
      "These intervals are general practice. The maker’s manual comes first; you can change each of them.",
    more: "Add details",
    maker: "Maker",
    makerExample: "Volvo Penta",
    model: "Model",
    serial: "Serial number",
    details: "Notes",
    added: "Equipment added.",
    saved: "Saved.",
    remove: "Delete this equipment?",
    removeText:
      "Its service plans, everything that was done and all photos are deleted as well. This cannot be undone.",
    removed: "Equipment deleted.",
  },
  tr: {
    add: "Ekipman ekle",
    edit: "Düzenle",
    kind: "Bu ne?",
    choose: "Seçin",
    name: "Adı",
    nameExample: "Sancak ana makine",
    nameMissing: "Bir ad yazın.",
    kindMissing: "Ne olduğunu seçin.",
    hours: "Çalışma saati",
    unit: "saat",
    hoursHint: "Saat sayacında yazan değer. Sayacı yoksa boş bırakın.",
    hoursWrong: "Bir sayı yazın, örneğin 1240,5.",
    ready: "BlueDeck hangi bakımları takip etsin?",
    readyHint:
      "Bu aralıklar genel öneridir. Üreticinin kılavuzunu esas alın; hepsini değiştirebilirsiniz.",
    more: "Ayrıntı ekle",
    maker: "Marka",
    makerExample: "Volvo Penta",
    model: "Model",
    serial: "Seri numarası",
    details: "Notlar",
    added: "Ekipman eklendi.",
    saved: "Kaydedildi.",
    remove: "Bu ekipman silinsin mi?",
    removeText:
      "Bakım planları, yapılan bakımlar ve bütün fotoğraflar da silinir. Bu işlem geri alınamaz.",
    removed: "Ekipman silindi.",
  },
} as const;

type EquipmentForm = {
  kind: EquipmentKind | "";
  name: string;
  hours: string;
  /** Ready-made services, by their English titles. */
  ready: string[];
  maker: string;
  model: string;
  serialNumber: string;
  place: string;
  details: string;
};

/** Everything a page knows that helps to fill in these forms. */
export type CareHelp = {
  yachtId: string;
  me: { profileId: string };
  people: ReadonlyArray<{ profileId: string; name: string; position: string }>;
  places: readonly string[];
};

/** Adds a machine with the services that usually belong to it, or changes it. */
export function EquipmentDialog({
  help: { yachtId, places },
  equipment,
  onClose,
  onSaved,
  onDeleted,
}: {
  help: CareHelp;
  equipment?: Equipment;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted?: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  // Sent once more after a lost answer nothing is there twice.
  const [ids] = useState(() => ({
    equipment: equipment?.id || crypto.randomUUID(),
    services: new Map<string, string>(),
  }));
  const [more, setMore] = useState(Boolean(equipment));
  const records = `/api/yachts/${yachtId}/records`;
  const address = `${records}/equipment/${ids.equipment}`;
  const { save, wasTried } = useRecordSaver();
  const mayRun = (kind: EquipmentForm["kind"]) =>
    Boolean(equipment) || (kind !== "" && kindsWithHours.includes(kind));

  function serviceId(title: string) {
    const id = ids.services.get(title) || crypto.randomUUID();
    ids.services.set(title, id);
    return id;
  }

  /** A plan of an earlier attempt that is no longer wanted. */
  async function takeBack(id: string) {
    try {
      await memberApi(`${records}/service/${id}`, { method: "DELETE" });
    } catch (error) {
      if (!(error instanceof MemberApiError && error.status === 404)) {
        throw error;
      }
    }
  }

  return (
    <FormDialog<EquipmentForm>
      title={equipment ? c.edit : c.add}
      start={{
        kind: equipment?.kind || "",
        name: equipment?.name || "",
        hours: numberText(equipment?.hours ?? null, language),
        ready: [],
        maker: equipment?.maker || "",
        model: equipment?.model || "",
        serialNumber: equipment?.serialNumber || "",
        place: placeLabel(equipment?.place || "", language),
        details: equipment?.details || "",
      }}
      check={({ kind, name, hours }) => {
        const shown = numberFrom(hours, language);
        return textsFor(
          [
            kind ? "" : "kind",
            name.trim() ? "" : "name",
            mayRun(kind) && (shown === undefined || (shown || 0) > maximumHours)
              ? "hours"
              : "",
          ].filter(Boolean),
          {
            kind: c.kindMissing,
            name: c.nameMissing,
            hours: c.hoursWrong,
          },
        );
      }}
      send={async (form, changed) => {
        const { ready = [], ...fields } = equipment ? changed : form;
        // What was typed before another kind was chosen does not count.
        const hasHours = mayRun(form.kind) && form.hours.trim() !== "";
        const body = {
          ...fields,
          ...("place" in fields ? { place: placeFrom(form.place) } : {}),
          ...("hours" in fields
            ? {
                hours: hasHours ? numberFrom(form.hours, language) : null,
                hoursOn: hasHours ? localDay() : null,
              }
            : {}),
        };
        if (equipment) {
          await memberApi(address, { method: "PATCH", body });
        } else {
          await save(`${records}/equipment`, ids.equipment, body);
          const usual = form.kind ? readyServices[form.kind] : [];
          // Each has the id of its title, whatever else is chosen.
          for (const { en, months, hours } of usual) {
            const id = serviceId(en);
            if (ready.includes(en)) {
              await save(`${records}/service`, id, {
                equipmentId: ids.equipment,
                title: en,
                everyMonths: months ?? null,
                everyHours: hasHours ? (hours ?? null) : null,
              });
            }
          }
          for (const [en, id] of ids.services) {
            const isChosen =
              ready.includes(en) && usual.some((service) => service.en === en);
            if (!isChosen && wasTried(id)) await takeBack(id);
          }
        }
        onSaved(ids.equipment);
      }}
      done={equipment ? c.saved : c.added}
      removal={
        equipment?.mayDelete && onDeleted
          ? {
              title: c.remove,
              text: c.removeText,
              done: c.removed,
              send: async () => {
                await memberApi(address, { method: "DELETE" });
                onDeleted();
              },
            }
          : undefined
      }
      onClose={onClose}
    >
      {({ form, set, problem, disabled }) => {
        const usual = form.kind ? readyServices[form.kind] : [];
        const showsHours = mayRun(form.kind);
        return (
          <>
            <Field label={c.kind} error={problem("kind")}>
              {(control) => (
                <select
                  {...control}
                  value={form.kind}
                  disabled={disabled}
                  onChange={(event) => {
                    const kind = event.target.value as EquipmentKind;
                    set("kind", kind);
                    if (!equipment) {
                      set(
                        "ready",
                        readyServices[kind].map(({ en }) => en),
                      );
                    }
                  }}
                >
                  <option value="" disabled>
                    {c.choose}
                  </option>
                  {equipmentKinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {equipmentKindLabels[kind][language]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={c.name} error={problem("name")}>
              {(control) => (
                <input
                  {...control}
                  value={form.name}
                  placeholder={c.nameExample}
                  maxLength={120}
                  disabled={disabled}
                  autoComplete="off"
                  enterKeyHint="done"
                  onChange={(event) => set("name", event.target.value)}
                />
              )}
            </Field>
            {showsHours ? (
              <Field
                label={c.hours}
                hint={c.hoursHint}
                error={problem("hours")}
                optional
              >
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
            {!equipment && usual.length ? (
              <Choices
                label={c.ready}
                hint={c.readyHint}
                options={usual.map((service) => ({
                  value: service.en,
                  label: `${service[language]} · ${intervalText(
                    {
                      everyMonths: service.months ?? null,
                      everyHours:
                        showsHours && form.hours
                          ? (service.hours ?? null)
                          : null,
                    },
                    language,
                  )}`,
                }))}
                value={form.ready}
                disabled={disabled}
                onChange={(ready) => set("ready", ready)}
              />
            ) : null}
            <MoreFields label={c.more} open={more} onToggle={setMore}>
              <FieldPair>
                <Field label={c.maker} optional>
                  {(control) => (
                    <input
                      {...control}
                      value={form.maker}
                      placeholder={c.makerExample}
                      maxLength={80}
                      disabled={disabled}
                      onChange={(event) => set("maker", event.target.value)}
                    />
                  )}
                </Field>
                <Field label={c.model} optional>
                  {(control) => (
                    <input
                      {...control}
                      value={form.model}
                      placeholder="D6-370"
                      maxLength={80}
                      disabled={disabled}
                      onChange={(event) => set("model", event.target.value)}
                    />
                  )}
                </Field>
              </FieldPair>
              <Field label={c.serial} optional>
                {(control) => (
                  <input
                    {...control}
                    value={form.serialNumber}
                    maxLength={80}
                    disabled={disabled}
                    autoComplete="off"
                    onChange={(event) =>
                      set("serialNumber", event.target.value)
                    }
                  />
                )}
              </Field>
              <PlaceField
                value={form.place}
                places={places}
                disabled={disabled}
                onChange={(place) => set("place", place)}
              />
              <Field label={c.details} optional>
                {(control) => (
                  <textarea
                    {...control}
                    rows={3}
                    value={form.details}
                    maxLength={2000}
                    disabled={disabled}
                    onChange={(event) => set("details", event.target.value)}
                  />
                )}
              </Field>
            </MoreFields>
          </>
        );
      }}
    </FormDialog>
  );
}
