"use client";

import { useState } from "react";
import { FormDialog, textsFor } from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { PersonField } from "../../../../components/PersonField";
import { PlaceField } from "../../../../components/PlaceField";
import {
  Field,
  FieldGroup,
  FieldPair,
  MoreFields,
  Segments,
} from "../../../../components/ui/Form";
import { NewPhotos, type NewPhoto } from "../../../../components/ui/NewPhotos";
import { memberApi } from "../../../../lib/memberApi";
import { useRecordSaver } from "../../../../lib/useRecordSaver";
import { sendRecordPhotos } from "../../../../lib/recordPhotos";
import { kindLabels, priorityLabels } from "../../../../lib/workLabels";
import { departmentLabel } from "../../../../lib/yachtLabels";
import { yachtDepartments } from "../../../../lib/yachtOperations";
import { placeFrom, placeLabel } from "../../../../lib/yachtPlaces";
import {
  newRecordPhotos,
  type YachtPerson,
} from "../../../../lib/yachtRecords";
import {
  maximumWorkDetails,
  maximumWorkTitle,
  workKinds,
  workPriorities,
  type WorkKind,
  type WorkOrderDetail,
  type WorkPriority,
} from "../../../../lib/yachtWork";

const copy = {
  en: {
    newDefect: "Report a defect",
    newWork: "Add work",
    edit: "Edit",
    kind: "What is it?",
    photos: "Photos",
    titleOf: { defect: "What is wrong?", work: "What has to be done?" },
    example: {
      defect: "Bilge pump is leaking",
      work: "Polish the rails on the foredeck",
    },
    titleMissing: "Say in a few words what it is.",
    priority: "How urgent is it?",
    more: "Add details",
    details: "Details",
    department: "Department",
    noDepartment: "Not chosen",
    due: "To be done by",
    send: { defect: "Report", work: "Add" },
    added: { defect: "Defect reported.", work: "Work added." },
    saved: "Saved.",
    remove: "Delete this entry?",
    removeText:
      "Its photos and notes are deleted as well. This cannot be undone.",
    removed: "Entry deleted.",
  },
  tr: {
    newDefect: "Arıza bildir",
    newWork: "İş ekle",
    edit: "Düzenle",
    kind: "Bu ne?",
    photos: "Fotoğraflar",
    titleOf: { defect: "Sorun ne?", work: "Ne yapılacak?" },
    example: {
      defect: "Sintine pompası damlatıyor",
      work: "Baş güvertedeki vardavelalar parlatılacak",
    },
    titleMissing: "Ne olduğunu birkaç kelimeyle yazın.",
    priority: "Ne kadar acil?",
    more: "Ayrıntı ekle",
    details: "Ayrıntılar",
    department: "Departman",
    noDepartment: "Seçilmedi",
    due: "Son gün",
    send: { defect: "Bildir", work: "Ekle" },
    added: { defect: "Arıza bildirildi.", work: "İş eklendi." },
    saved: "Kaydedildi.",
    remove: "Bu kayıt silinsin mi?",
    removeText: "Fotoğrafları ve notları da silinir. Bu işlem geri alınamaz.",
    removed: "Kayıt silindi.",
  },
} as const;

type WorkForm = {
  kind: WorkKind;
  title: string;
  place: string;
  priority: WorkPriority;
  details: string;
  department: string;
  personId: string;
  dueDate: string;
  photos: NewPhoto[];
};

/** Everything a page knows that helps to fill in the form. */
export type WorkFormHelp = {
  yachtId: string;
  me: { profileId: string };
  isCaptain: boolean;
  people: readonly YachtPerson[];
  places: readonly string[];
};

/** Writes down a defect or work, or changes what was written. */
export function WorkDialog({
  help,
  kind = "defect",
  department = "",
  work,
  onClose,
  onSaved,
  onDeleted,
}: {
  help: WorkFormHelp;
  kind?: WorkKind;
  /** The own department stands there for something new. */
  department?: string;
  work?: WorkOrderDetail;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted?: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { yachtId, me, isCaptain, places } = help;
  // Sent once more after a lost answer it stays one entry.
  const [id] = useState(() => work?.id || crypto.randomUUID());
  const [more, setMore] = useState(Boolean(work));
  const address = `/api/yachts/${yachtId}/work`;
  const { save } = useRecordSaver();
  // The crew takes work on; only the captain gives it to others.
  const people = help.people.filter(
    ({ profileId }) =>
      isCaptain || profileId === me.profileId || profileId === work?.personId,
  );

  return (
    <FormDialog<WorkForm>
      title={work ? c.edit : kind === "defect" ? c.newDefect : c.newWork}
      start={{
        kind: work?.kind || kind,
        title: work?.title || "",
        place: placeLabel(work?.place || "", language),
        priority: work?.priority || "normal",
        details: work?.details || "",
        department: work ? work.department : department,
        personId: work?.personId || "",
        dueDate: work?.dueDate || "",
        photos: [],
      }}
      check={({ title }) =>
        textsFor(title.trim() ? [] : ["title"], { title: c.titleMissing })
      }
      send={async (form, changed) => {
        const { photos, ...fields } = work ? changed : form;
        const body = {
          ...fields,
          ...("place" in fields ? { place: placeFrom(form.place) } : {}),
          ...("dueDate" in fields ? { dueDate: form.dueDate || null } : {}),
        };
        if (work) {
          await memberApi(`${address}/${id}`, { method: "PATCH", body });
        } else {
          await save(address, id, body);
          await sendRecordPhotos(yachtId, { kind: "work", id }, photos || []);
        }
        onSaved(id);
      }}
      sendLabel={work ? undefined : c.send[kind]}
      done={work ? c.saved : c.added[kind]}
      removal={
        work && onDeleted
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
      {({ form, set, problem, disabled, onPreparing }) => (
        <>
          {work ? (
            <FieldGroup label={c.kind}>
              <Segments
                label={c.kind}
                value={form.kind}
                options={workKinds.map((value) => ({
                  value,
                  label: kindLabels[value][language],
                }))}
                onChange={(value) => set("kind", value)}
              />
            </FieldGroup>
          ) : (
            <NewPhotos
              label={c.photos}
              photos={form.photos}
              most={newRecordPhotos}
              disabled={disabled}
              onChange={(photos) => set("photos", photos)}
              onPreparing={onPreparing}
            />
          )}
          <Field label={c.titleOf[form.kind]} error={problem("title")}>
            {(control) => (
              <input
                {...control}
                value={form.title}
                placeholder={c.example[form.kind]}
                maxLength={maximumWorkTitle}
                disabled={disabled}
                autoComplete="off"
                enterKeyHint="done"
                onChange={(event) => set("title", event.target.value)}
              />
            )}
          </Field>
          <PlaceField
            value={form.place}
            places={places}
            disabled={disabled}
            onChange={(place) => set("place", place)}
          />
          <FieldGroup label={c.priority}>
            <Segments
              label={c.priority}
              value={form.priority}
              options={workPriorities.map((value) => ({
                value,
                label: priorityLabels[value][language],
              }))}
              onChange={(value) => set("priority", value)}
            />
          </FieldGroup>
          <MoreFields label={c.more} open={more} onToggle={setMore}>
            <Field label={c.details} optional>
              {(control) => (
                <textarea
                  {...control}
                  rows={4}
                  value={form.details}
                  maxLength={maximumWorkDetails}
                  disabled={disabled}
                  onChange={(event) => set("details", event.target.value)}
                />
              )}
            </Field>
            <PersonField
              value={form.personId}
              people={people}
              me={me.profileId}
              disabled={disabled}
              onChange={(personId) => set("personId", personId)}
            />
            <FieldPair>
              <Field label={c.department} optional>
                {(control) => (
                  <select
                    {...control}
                    value={form.department}
                    disabled={disabled}
                    onChange={(event) => set("department", event.target.value)}
                  >
                    <option value="">{c.noDepartment}</option>
                    {yachtDepartments.map((name) => (
                      <option key={name} value={name}>
                        {departmentLabel(name, language)}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label={c.due} optional>
                {(control) => (
                  <input
                    {...control}
                    type="date"
                    value={form.dueDate}
                    disabled={disabled}
                    onChange={(event) => set("dueDate", event.target.value)}
                  />
                )}
              </Field>
            </FieldPair>
          </MoreFields>
        </>
      )}
    </FormDialog>
  );
}
