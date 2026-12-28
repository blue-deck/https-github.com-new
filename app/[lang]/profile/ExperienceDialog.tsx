"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { FormDialog, textsFor } from "../../components/FormDialog";
import { useLanguage } from "../../components/LanguageProvider";
import { LocationField } from "../../components/LocationField";
import { PositionSelect } from "../../components/PositionSelect";
import { Button } from "../../components/ui/Button";
import {
  Checkbox,
  Field,
  FieldGroup,
  FieldPair,
  InputGroup,
  MoreFields,
  Segments,
  Switch,
} from "../../components/ui/Form";
import { MonthField } from "../../components/ui/MonthField";
import { PhotoField } from "../../components/ui/PhotoField";
import {
  crewProfileLimits,
  crewYachtPrograms,
  crewYachtTypes,
  type CrewExperience,
  type CrewExperienceEntry,
  type ExperienceReference,
} from "../../lib/crewProfile";
import {
  checkCrewExperience,
  checkReference,
} from "../../lib/crewProfileRequest";
import { changeOwnProfile } from "../../lib/ownProfile";
import { ReferenceFields } from "./ReferenceFields";
import { WordSelect } from "./WordSelect";

const longest = crewProfileLimits.duties;

const copy = {
  en: {
    add: "Add experience",
    where: "Where did you work?",
    onYacht: "On a yacht",
    elsewhere: "Elsewhere",
    yacht: "Name of the yacht",
    company: "Company",
    position: "Position",
    start: "Start",
    end: "End",
    current: "I still work here",
    duties: "What you did",
    dutiesHint: "A few sentences about your duties.",
    length: (length: number) => `${length} of ${longest} characters`,
    type: "Type of yacht",
    program: "Use",
    size: "Length",
    unit: "Unit of the length",
    location: "Place",
    photo: "Photo",
    photoHint: "Shown on your CV.",
    photoAlt: "Where you worked",
    references: "References",
    referencesHint: "People who can tell about your work.",
    addReference: "Add reference",
    onRequest: "Do not name them on my CV",
    onRequestHint: "It then says “References on request”.",
    saved: "Your experience was saved.",
    removeTitle: "Delete this experience?",
    removeText:
      "It disappears from your profile and your CV together with its references. This cannot be undone.",
    removed: "The experience was deleted.",
    problems: {
      position: "Enter your position.",
      startDate: "Choose the month and the year. They cannot be in the future.",
      endDate:
        "Choose the month and the year, or say that you still work here.",
      yachtSize: "Enter a number, for example 45.",
    },
    yachtMissing: "Enter the name of the yacht.",
    companyMissing: "Enter the name of the company.",
    endsBefore: "The end cannot be before the start.",
  },
  tr: {
    add: "Deneyim ekle",
    where: "Nerede çalıştınız?",
    onYacht: "Yatta",
    elsewhere: "Başka bir işte",
    yacht: "Yatın adı",
    company: "İş yeri",
    position: "Pozisyon",
    start: "Başlangıç",
    end: "Bitiş",
    current: "Hâlâ burada çalışıyorum",
    duties: "Yaptığınız iş",
    dutiesHint: "Görevlerinizi birkaç cümleyle anlatın.",
    length: (length: number) => `${length} / ${longest} karakter`,
    type: "Yat türü",
    program: "Kullanım",
    size: "Uzunluk",
    unit: "Uzunluk birimi",
    location: "Yer",
    photo: "Fotoğraf",
    photoHint: "CV’nizde görünür.",
    photoAlt: "Çalıştığınız yer",
    references: "Referanslar",
    referencesHint: "Çalışmanızı anlatabilecek kişiler.",
    addReference: "Referans ekle",
    onRequest: "CV’mde adları yazmasın",
    onRequestHint: "Yerine “Referans istendiğinde verilir” yazar.",
    saved: "Deneyiminiz kaydedildi.",
    removeTitle: "Bu deneyim silinsin mi?",
    removeText:
      "Referanslarıyla birlikte profilinizden ve CV’nizden kalkar. Geri alınamaz.",
    removed: "Deneyim silindi.",
    problems: {
      position: "Pozisyonunuzu belirtin.",
      startDate: "Ayı ve yılı seçin. İleri bir tarih olamaz.",
      endDate: "Ayı ve yılı seçin ya da hâlâ orada çalıştığınızı işaretleyin.",
      yachtSize: "Bir sayı yazın, örneğin 45.",
    },
    yachtMissing: "Yatın adını yazın.",
    companyMissing: "İş yerinin adını yazın.",
    endsBefore: "Bitiş, başlangıçtan önce olamaz.",
  },
} as const;

type ExperienceForm = {
  elsewhere: boolean;
  name: string;
  position: string;
  startMonth: string;
  endMonth: string;
  current: boolean;
  duties: string;
  yachtType: string;
  yachtProgram: string;
  size: string;
  unit: string;
  location: string;
  photo: File | string;
  referencesOnRequest: boolean;
  references: ExperienceReference[];
};

const nobody: ExperienceReference = {
  name: "",
  role: "",
  phone: "",
  email: "",
};
const isSomebody = (person: ExperienceReference) =>
  Object.values(person).some((text) => text.trim());

function formOf(experience: CrewExperience | null): ExperienceForm {
  const [size = "", unit = "m"] = experience?.yachtSize.split(" ") || [];
  return {
    elsewhere: experience?.elsewhere ?? false,
    name: experience?.name || "",
    position: experience?.position || "",
    startMonth: experience?.startDate.slice(0, 7) || "",
    endMonth: experience?.endDate.slice(0, 7) || "",
    current: experience ? !experience.endDate : false,
    duties: experience?.duties || "",
    yachtType: experience?.yachtType || "",
    yachtProgram: experience?.yachtProgram || "",
    size,
    unit: unit === "ft" ? "ft" : "m",
    location: experience?.location || "",
    photo: experience?.photo || "",
    referencesOnRequest: experience?.referencesOnRequest ?? false,
    references: experience?.references || [],
  };
}

/**
 * What is sent. People choose months; the day they once gave stays as long as
 * its month does. A date that is still missing is null.
 */
function entryOf(form: ExperienceForm, before: CrewExperience | null) {
  const day = (month: string, stored = "", place: "first" | "last") => {
    if (!/^\d{4}-\d\d$/.test(month)) return null;
    if (stored.startsWith(month)) return stored;
    if (place === "first") return `${month}-01`;
    const [year, number] = month.split("-").map(Number);
    return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
  };
  const size = form.size.trim().replace(",", ".");
  const ofYacht = (text: string) => (form.elsewhere ? "" : text);
  return {
    elsewhere: form.elsewhere,
    name: form.name,
    position: form.position,
    startDate: day(form.startMonth, before?.startDate, "first"),
    endDate: form.current ? "" : day(form.endMonth, before?.endDate, "last"),
    yachtType: ofYacht(form.yachtType),
    yachtProgram: ofYacht(form.yachtProgram),
    yachtSize: ofYacht(size && `${size} ${form.unit}`),
    location: form.location,
    duties: form.duties,
    referencesOnRequest: form.referencesOnRequest,
    references: form.references.filter(isSomebody),
  } satisfies Record<keyof CrewExperienceEntry, unknown>;
}

/** Adds a time of work, or changes one. */
export function ExperienceDialog({
  experience,
  onClose,
}: {
  experience: CrewExperience | null;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  // The id is chosen here, so that a second attempt never adds it twice.
  const [id] = useState(() => experience?.id || crypto.randomUUID());
  const [year] = useState(() => new Date().getFullYear());
  const [showReferences, setShowReferences] = useState(
    Boolean(experience?.references.length || experience?.referencesOnRequest),
  );
  const address = `/experiences/${id}`;

  function check(form: ExperienceForm) {
    const entry = entryOf(form, experience);
    const { problems } = checkCrewExperience(entry);
    const people = form.references.flatMap((person, index) =>
      isSomebody(person)
        ? checkReference(person).problems.map((field) => `${field}-${index}`)
        : [],
    );
    return textsFor([...problems, ...people], {
      ...c.problems,
      name: form.elsewhere ? c.companyMissing : c.yachtMissing,
      ...(entry.startDate && entry.endDate ? { endDate: c.endsBefore } : {}),
    });
  }

  function send(form: ExperienceForm) {
    const body = new FormData();
    body.set("experience", JSON.stringify(entryOf(form, experience)));
    if (form.photo instanceof File) body.set("photo", form.photo);
    else if (!form.photo && experience?.photo) body.set("removePhoto", "true");
    return changeOwnProfile({ method: "PUT", body }, address);
  }

  return (
    <FormDialog
      title={experience?.name || c.add}
      start={formOf(experience)}
      check={check}
      send={send}
      done={c.saved}
      removal={
        experience
          ? {
              title: c.removeTitle,
              text: c.removeText,
              done: c.removed,
              send: () => changeOwnProfile({ method: "DELETE" }, address),
            }
          : undefined
      }
      onClose={onClose}
    >
      {({ form, set, problem, disabled, onPreparing }) => (
        <>
          <FieldGroup label={c.where}>
            <Segments
              label={c.where}
              options={[
                { value: "yacht", label: c.onYacht },
                { value: "elsewhere", label: c.elsewhere },
              ]}
              value={form.elsewhere ? "elsewhere" : "yacht"}
              onChange={(place) => set("elsewhere", place === "elsewhere")}
            />
          </FieldGroup>
          <FieldPair>
            <Field
              label={form.elsewhere ? c.company : c.yacht}
              error={problem("name")}
            >
              {(control) => (
                <input
                  {...control}
                  value={form.name}
                  maxLength={crewProfileLimits.name}
                  disabled={disabled}
                  autoComplete="off"
                  onChange={(event) => set("name", event.target.value)}
                />
              )}
            </Field>
            <Field label={c.position} error={problem("position")}>
              {(control) =>
                form.elsewhere ? (
                  <input
                    {...control}
                    value={form.position}
                    maxLength={crewProfileLimits.name}
                    disabled={disabled}
                    autoComplete="off"
                    onChange={(event) => set("position", event.target.value)}
                  />
                ) : (
                  <PositionSelect
                    control={control}
                    value={form.position}
                    disabled={disabled}
                    onChange={(position) => set("position", position)}
                  />
                )
              }
            </Field>
            <Field label={c.start} error={problem("startDate")}>
              {(control) => (
                <MonthField
                  control={control}
                  label={c.start}
                  value={form.startMonth}
                  years={{ first: year - 60, last: year }}
                  disabled={disabled}
                  onChange={(month) => set("startMonth", month)}
                />
              )}
            </Field>
            {form.current ? null : (
              <Field label={c.end} error={problem("endDate")}>
                {(control) => (
                  <MonthField
                    control={control}
                    label={c.end}
                    value={form.endMonth}
                    years={{ first: year - 60, last: year + 1 }}
                    disabled={disabled}
                    onChange={(month) => set("endMonth", month)}
                  />
                )}
              </Field>
            )}
          </FieldPair>
          <Checkbox
            name="current"
            checked={form.current}
            onChange={(current) => set("current", current)}
          >
            {c.current}
          </Checkbox>
          <Field
            label={c.duties}
            hint={form.duties ? c.length(form.duties.length) : c.dutiesHint}
            error={problem("duties")}
          >
            {(control) => (
              <textarea
                {...control}
                rows={4}
                value={form.duties}
                maxLength={longest}
                disabled={disabled}
                onChange={(event) => set("duties", event.target.value)}
              />
            )}
          </Field>
          <FieldPair>
            {form.elsewhere ? null : (
              <>
                <Field label={c.type}>
                  {(control) => (
                    <WordSelect
                      control={control}
                      words={crewYachtTypes}
                      value={form.yachtType}
                      disabled={disabled}
                      onChange={(type) => set("yachtType", type)}
                    />
                  )}
                </Field>
                <Field label={c.program}>
                  {(control) => (
                    <WordSelect
                      control={control}
                      words={crewYachtPrograms}
                      value={form.yachtProgram}
                      disabled={disabled}
                      onChange={(program) => set("yachtProgram", program)}
                    />
                  )}
                </Field>
                <Field label={c.size} error={problem("yachtSize")}>
                  {(control) => (
                    <InputGroup>
                      <input
                        {...control}
                        inputMode="decimal"
                        value={form.size}
                        maxLength={5}
                        disabled={disabled}
                        autoComplete="off"
                        onChange={(event) => set("size", event.target.value)}
                      />
                      <select
                        aria-label={c.unit}
                        value={form.unit}
                        disabled={disabled}
                        onChange={(event) => set("unit", event.target.value)}
                      >
                        <option value="m">m</option>
                        <option value="ft">ft</option>
                      </select>
                    </InputGroup>
                  )}
                </Field>
              </>
            )}
            <Field label={c.location} error={problem("location")}>
              {(control) => (
                <LocationField
                  control={control}
                  value={form.location}
                  disabled={disabled}
                  onChange={(location) => set("location", location)}
                />
              )}
            </Field>
          </FieldPair>
          <PhotoField
            optional
            label={c.photo}
            hint={c.photoHint}
            alt={c.photoAlt}
            photo={form.photo}
            disabled={disabled}
            onChange={(photo) => set("photo", photo)}
            onPreparing={onPreparing}
          />
          <MoreFields
            label={c.references}
            open={showReferences}
            onToggle={setShowReferences}
          >
            {form.references.map((person, index) => (
              <ReferenceFields
                key={index}
                number={index + 1}
                person={person}
                problem={(field) => problem(`${field}-${index}`)}
                disabled={disabled}
                onChange={(changed) =>
                  set(
                    "references",
                    form.references.map((other, place) =>
                      place === index ? changed : other,
                    ),
                  )
                }
                onRemove={() =>
                  set(
                    "references",
                    form.references.filter((_, place) => place !== index),
                  )
                }
              />
            ))}
            {form.references.length < crewProfileLimits.references ? (
              <FieldGroup
                label={form.references.length ? "" : c.referencesHint}
              >
                <Button
                  size="small"
                  icon={Plus}
                  disabled={disabled}
                  onClick={() =>
                    set("references", [...form.references, nobody])
                  }
                >
                  {c.addReference}
                </Button>
              </FieldGroup>
            ) : null}
            <Switch
              label={c.onRequest}
              hint={c.onRequestHint}
              checked={form.referencesOnRequest}
              disabled={disabled}
              onChange={(onRequest) => set("referencesOnRequest", onRequest)}
            />
          </MoreFields>
        </>
      )}
    </FormDialog>
  );
}
