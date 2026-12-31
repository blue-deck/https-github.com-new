"use client";

import { useState } from "react";
import {
  FormDialog,
  textsFor,
  type FormParts,
} from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Choices } from "../../../../components/ui/Choices";
import {
  Field,
  FieldGroup,
  FieldPair,
  MoreFields,
  Segments,
} from "../../../../components/ui/Form";
import { NewPhotos, type NewPhoto } from "../../../../components/ui/NewPhotos";
import { NumberInput } from "../../../../components/ui/NumberInput";
import { localDay } from "../../../../lib/checklists";
import {
  directionLabel,
  drillLabels,
  logKindLabels,
  seaNames,
  windNames,
} from "../../../../lib/logTexts";
import { memberApi } from "../../../../lib/memberApi";
import { useRecordSaver } from "../../../../lib/useRecordSaver";
import { formatNumber, numberFrom, numberText } from "../../../../lib/numbers";
import { sendRecordPhotos } from "../../../../lib/recordPhotos";
import {
  drillKinds,
  logKinds,
  minutesUnderway,
  windDirections,
  type DrillKind,
  type LogEntry,
  type LogKind,
  type YachtLog,
} from "../../../../lib/yachtLog";
import { newRecordPhotos } from "../../../../lib/yachtRecords";

const copy = {
  en: {
    add: "Add entry",
    edit: "Edit",
    kind: "What do you want to write down?",
    from: "From",
    to: "To",
    fromMissing: "Say where the voyage began.",
    left: "Left on",
    leftAt: "at",
    arrived: "Arrived on",
    arrivedAt: "at",
    arrivalWrong: "The arrival lies before the departure. Check day and time.",
    distance: "Distance",
    people: "On board",
    more: "Add weather and engine hours",
    wind: "Wind",
    windFrom: "Wind from",
    sea: "Sea",
    unknown: "Not entered",
    hours: (name: string) => `${name}, running hours`,
    hoursUnit: "hours",
    last: (hours: string) => `Last: ${hours}`,
    fuel: "Fuel",
    water: "Water",
    fuelMissing: "Enter how much fuel or water came on board.",
    where: "Where?",
    whereExample: "Milta Marina, Bodrum",
    drill: "Which drill?",
    takingPart: "Who took part?",
    former: "A former member",
    day: "Day",
    dayMissing: "Choose the day.",
    dayLate: "This day has not come yet.",
    time: "Time",
    until: "Until",
    details: "Notes",
    incident: "What happened?",
    note: "Your note",
    textMissing: "Write a few words.",
    number: "Enter a number.",
    photos: "Photos",
    added: "Entry added.",
    saved: "Saved.",
    remove: "Delete this entry?",
    removeText: "Its photos are deleted as well. This cannot be undone.",
    removed: "Entry deleted.",
  },
  tr: {
    add: "Kayıt ekle",
    edit: "Düzenle",
    kind: "Ne yazmak istiyorsunuz?",
    from: "Nereden?",
    to: "Nereye?",
    fromMissing: "Seyrin başladığı yeri yazın.",
    left: "Kalkış günü",
    leftAt: "Kalkış saati",
    arrived: "Varış günü",
    arrivedAt: "Varış saati",
    arrivalWrong:
      "Varış, kalkıştan önce görünüyor. Günü ve saati kontrol edin.",
    distance: "Mesafe",
    people: "Kaç kişi?",
    more: "Hava ve makine saati ekle",
    wind: "Rüzgâr",
    windFrom: "Rüzgârın yönü",
    sea: "Deniz",
    unknown: "Girilmedi",
    hours: (name: string) => `${name}, çalışma saati`,
    hoursUnit: "saat",
    last: (hours: string) => `Son değer: ${hours}`,
    fuel: "Yakıt",
    water: "Su",
    fuelMissing: "Alınan yakıtı ya da suyu yazın.",
    where: "Nerede?",
    whereExample: "Milta Marina, Bodrum",
    drill: "Hangi tatbikat?",
    takingPart: "Kimler katıldı?",
    former: "Eski bir üye",
    day: "Gün",
    dayMissing: "Günü seçin.",
    dayLate: "Bu gün henüz gelmedi.",
    time: "Saat",
    until: "Bitiş",
    details: "Notlar",
    incident: "Ne oldu?",
    note: "Notunuz",
    textMissing: "Birkaç kelime yazın.",
    number: "Bir sayı yazın.",
    photos: "Fotoğraflar",
    added: "Kayıt eklendi.",
    saved: "Kaydedildi.",
    remove: "Bu kayıt silinsin mi?",
    removeText: "Fotoğrafları da silinir. Bu işlem geri alınamaz.",
    removed: "Kayıt silindi.",
  },
} as const;

type LogForm = {
  kind: LogKind;
  day: string;
  startsAt: string;
  endsOn: string;
  endsAt: string;
  fromPlace: string;
  toPlace: string;
  distance: string;
  people: string;
  wind: string;
  windFrom: string;
  sea: string;
  fuel: string;
  water: string;
  drill: DrillKind;
  takingPart: string[];
  /** What each hour meter shows, by the machine. */
  hours: Record<string, string>;
  details: string;
  photos: NewPhoto[];
};

const numbers = ["distance", "people", "fuel", "water"] as const;

/** What belongs to each kind of entry; the rest is not sent. */
const fieldsOf: Record<LogKind, ReadonlyArray<keyof LogForm>> = {
  voyage: [
    "startsAt",
    "endsOn",
    "endsAt",
    "fromPlace",
    "toPlace",
    "distance",
    "people",
    "wind",
    "windFrom",
    "sea",
    "hours",
  ],
  fuel: ["toPlace", "fuel", "water"],
  drill: ["startsAt", "endsAt", "drill", "takingPart"],
  incident: ["startsAt", "toPlace"],
  note: ["startsAt"],
};

/** Writes something down in the logbook, or corrects it. */
export function LogDialog({
  data: { yacht, people, machines },
  entry,
  onClose,
  onSaved,
}: {
  data: YachtLog;
  entry?: LogEntry;
  onClose: () => void;
  /** The day the entry stands on now. */
  onSaved: (day: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  // Sent once more after a lost answer it stays one entry.
  const [id] = useState(() => entry?.id || crypto.randomUUID());
  const [more, setMore] = useState(
    Boolean(
      entry &&
      (entry.wind !== null ||
        entry.sea !== null ||
        entry.windFrom ||
        entry.engineHours.length),
    ),
  );
  const address = `/api/yachts/${yacht.id}/records/log`;
  const { save } = useRecordSaver();
  // Whoever took part stays on the list, also after leaving the yacht.
  const crew = [
    ...people.map(({ profileId, name }) => ({ value: profileId, label: name })),
    ...(entry?.takingPart || [])
      .filter(({ id: person }) =>
        people.every(({ profileId }) => profileId !== person),
      )
      .map(({ id: person, name }) => ({
        value: person,
        label: name || c.former,
      })),
  ];
  const asText = (value: number | null | undefined) =>
    numberText(value ?? null, language);

  function check(form: LogForm) {
    const isVoyage = form.kind === "voyage";
    const relevant = fieldsOf[form.kind];
    const arrival = isVoyage && {
      ...form,
      startsAt: form.startsAt || null,
      endsAt: form.endsAt || null,
      endsOn: form.endsOn || null,
    };
    const wrongArrival =
      arrival &&
      ((form.endsOn && form.endsOn < form.day) ||
        (arrival.startsAt &&
          arrival.endsAt &&
          minutesUnderway(arrival) === null));
    const wrongNumbers = numbers.filter(
      (name) =>
        relevant.includes(name) &&
        numberFrom(form[name], language) === undefined,
    );
    const wrongHours = isVoyage
      ? Object.entries(form.hours).filter(
          ([, text]) => numberFrom(text, language) === undefined,
        )
      : [];
    const needsFuel =
      form.kind === "fuel" &&
      !numberFrom(form.fuel, language) &&
      !numberFrom(form.water, language);
    const needsText =
      (form.kind === "incident" || form.kind === "note") &&
      !form.details.trim();
    return textsFor(
      [
        form.day && form.day <= localDay() ? "" : "day",
        isVoyage && !form.fromPlace.trim() ? "fromPlace" : "",
        wrongArrival ? "endsAt" : "",
        needsFuel ? "fuel" : "",
        needsText ? "details" : "",
        ...wrongNumbers,
        ...wrongHours.map(([machine]) => `hours-${machine}`),
      ].filter(Boolean),
      {
        day: form.day ? c.dayLate : c.dayMissing,
        fromPlace: c.fromMissing,
        endsAt: c.arrivalWrong,
        details: c.textMissing,
        ...Object.fromEntries(
          [
            ...wrongNumbers,
            ...wrongHours.map(([machine]) => `hours-${machine}`),
          ].map((name) => [name, c.number]),
        ),
        ...(needsFuel && !wrongNumbers.length ? { fuel: c.fuelMissing } : {}),
      },
    );
  }

  /** Only what belongs to this kind of entry, as the server keeps it. */
  function bodyOf(form: LogForm, sent: Partial<LogForm>) {
    const body: Record<string, unknown> = {};
    const names = (Object.keys(sent) as Array<keyof LogForm>).filter(
      (name) =>
        ["kind", "day", "details"].includes(name) ||
        fieldsOf[form.kind].includes(name),
    );
    for (const name of names) {
      if (name === "hours") {
        body.engineHours = [
          ...machines.flatMap(({ id: machine, name: called }) => {
            const hours = numberFrom(form.hours[machine] || "", language);
            return typeof hours === "number"
              ? [{ id: machine, name: called, hours }]
              : [];
          }),
          // Machines that are gone keep what their meters showed.
          ...(entry?.engineHours || []).filter((shown) =>
            machines.every(({ id: machine }) => machine !== shown.id),
          ),
        ];
      } else if (name === "wind" || name === "sea") {
        body[name] = form[name] === "" ? null : Number(form[name]);
      } else if ((numbers as readonly string[]).includes(name)) {
        body[name] = numberFrom(form[name] as string, language);
      } else {
        body[name] = form[name];
      }
    }
    return body;
  }

  return (
    <FormDialog<LogForm>
      title={entry ? c.edit : c.add}
      start={{
        kind: entry?.kind || "voyage",
        day: entry?.day || localDay(),
        startsAt: entry?.startsAt || "",
        endsOn: entry ? entry.endsOn || entry.day : localDay(),
        endsAt: entry?.endsAt || "",
        fromPlace: entry?.fromPlace || "",
        toPlace: entry?.toPlace || "",
        distance: asText(entry?.distance),
        people: asText(entry?.people),
        wind: entry?.wind == null ? "" : String(entry.wind),
        windFrom: entry?.windFrom || "",
        sea: entry?.sea == null ? "" : String(entry.sea),
        fuel: asText(entry?.fuel),
        water: asText(entry?.water),
        drill: entry?.drill || "fire",
        takingPart: entry
          ? entry.takingPart.map(({ id: person }) => person)
          : people.map(({ profileId }) => profileId),
        hours: Object.fromEntries(
          machines.map(({ id: machine }) => [
            machine,
            asText(
              entry?.engineHours.find((shown) => shown.id === machine)?.hours,
            ),
          ]),
        ),
        details: entry?.details || "",
        photos: [],
      }}
      check={check}
      send={async (form, changed) => {
        const { photos, ...fields } = entry ? changed : form;
        const body = bodyOf(form, fields);
        if (entry) {
          if (Object.keys(body).length) {
            await memberApi(`${address}/${id}`, { method: "PATCH", body });
          }
        } else {
          await save(address, id, body);
          const owner = { kind: "log", id } as const;
          await sendRecordPhotos(yacht.id, owner, photos || []);
        }
        onSaved(form.day);
      }}
      done={entry ? c.saved : c.added}
      removal={
        entry?.mayDelete
          ? {
              title: c.remove,
              text: c.removeText,
              done: c.removed,
              send: async () => {
                await memberApi(`${address}/${id}`, { method: "DELETE" });
                onSaved(entry.day);
              },
            }
          : undefined
      }
      onClose={onClose}
    >
      {(parts) => {
        const { form, set, problem, disabled, onPreparing } = parts;
        const written = form.kind === "incident" || form.kind === "note";
        return (
          <>
            {entry ? null : (
              <FieldGroup label={c.kind}>
                <Segments
                  label={c.kind}
                  value={form.kind}
                  options={logKinds.map((value) => ({
                    value,
                    label: logKindLabels[value][language],
                  }))}
                  onChange={(kind) => set("kind", kind)}
                />
              </FieldGroup>
            )}
            {form.kind === "voyage" ? (
              <VoyageFields
                parts={parts}
                machines={machines}
                more={more}
                onMore={setMore}
              />
            ) : (
              <>
                {form.kind === "drill" ? (
                  <Field label={c.drill}>
                    {(control) => (
                      <select
                        {...control}
                        value={form.drill}
                        disabled={disabled}
                        onChange={(event) =>
                          set("drill", event.target.value as DrillKind)
                        }
                      >
                        {drillKinds.map((drill) => (
                          <option key={drill} value={drill}>
                            {drillLabels[drill][language]}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                ) : null}
                {form.kind === "fuel" ? (
                  <FieldPair short>
                    <Field label={c.fuel} error={problem("fuel")}>
                      {(control) => (
                        <NumberInput
                          control={control}
                          value={form.fuel}
                          unit="L"
                          disabled={disabled}
                          onChange={(fuel) => set("fuel", fuel)}
                        />
                      )}
                    </Field>
                    <Field label={c.water} error={problem("water")} optional>
                      {(control) => (
                        <NumberInput
                          control={control}
                          value={form.water}
                          unit="L"
                          disabled={disabled}
                          onChange={(water) => set("water", water)}
                        />
                      )}
                    </Field>
                  </FieldPair>
                ) : null}
                <FieldPair short>
                  <DayField parts={parts} label={c.day} />
                  {form.kind === "fuel" ? null : (
                    <Field label={c.time} optional>
                      {(control) => (
                        <input
                          {...control}
                          type="time"
                          value={form.startsAt}
                          disabled={disabled}
                          onChange={(event) =>
                            set("startsAt", event.target.value)
                          }
                        />
                      )}
                    </Field>
                  )}
                </FieldPair>
                {form.kind === "drill" ? (
                  <Choices
                    label={c.takingPart}
                    options={crew}
                    value={form.takingPart}
                    disabled={disabled}
                    onChange={(takingPart) => set("takingPart", takingPart)}
                  />
                ) : null}
                {form.kind === "fuel" || form.kind === "incident" ? (
                  <Field label={c.where} optional>
                    {(control) => (
                      <input
                        {...control}
                        value={form.toPlace}
                        placeholder={c.whereExample}
                        maxLength={120}
                        disabled={disabled}
                        autoComplete="off"
                        onChange={(event) => set("toPlace", event.target.value)}
                      />
                    )}
                  </Field>
                ) : null}
              </>
            )}
            <Field
              label={
                form.kind === "incident"
                  ? c.incident
                  : form.kind === "note"
                    ? c.note
                    : c.details
              }
              error={problem("details")}
              optional={!written}
            >
              {(control) => (
                <textarea
                  {...control}
                  rows={3}
                  value={form.details}
                  maxLength={4000}
                  disabled={disabled}
                  onChange={(event) => set("details", event.target.value)}
                />
              )}
            </Field>
            {entry ? null : (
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
        );
      }}
    </FormDialog>
  );
}

function DayField({
  parts: { form, set, problem, disabled },
  label,
}: {
  parts: FormParts<LogForm>;
  label: string;
}) {
  return (
    <Field label={label} error={problem("day")}>
      {(control) => (
        <input
          {...control}
          type="date"
          value={form.day}
          max={localDay()}
          disabled={disabled}
          onChange={(event) => {
            const day = event.target.value;
            // Most voyages end on the day they begin.
            if (form.endsOn === form.day || form.endsOn < day) {
              set("endsOn", day);
            }
            set("day", day);
          }}
        />
      )}
    </Field>
  );
}

function VoyageFields({
  parts,
  machines,
  more,
  onMore,
}: {
  parts: FormParts<LogForm>;
  machines: YachtLog["machines"];
  more: boolean;
  onMore: (open: boolean) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const { form, set, problem, disabled } = parts;
  const time = (name: "startsAt" | "endsAt", label: string) => (
    <Field label={label} error={problem(name)}>
      {(control) => (
        <input
          {...control}
          type="time"
          value={form[name]}
          disabled={disabled}
          onChange={(event) => set(name, event.target.value)}
        />
      )}
    </Field>
  );
  const place = (
    name: "fromPlace" | "toPlace",
    label: string,
    example: string,
  ) => (
    <Field label={label} error={problem(name)}>
      {(control) => (
        <input
          {...control}
          value={form[name]}
          placeholder={example}
          maxLength={120}
          disabled={disabled}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(event) => set(name, event.target.value)}
        />
      )}
    </Field>
  );
  const scale = (
    name: "wind" | "sea",
    label: string,
    names: readonly string[],
  ) => (
    <Field label={label} optional>
      {(control) => (
        <select
          {...control}
          value={form[name]}
          disabled={disabled}
          onChange={(event) => set(name, event.target.value)}
        >
          <option value="">{c.unknown}</option>
          {names.map((called, force) => (
            <option key={force} value={force}>
              {`${force} · ${called}`}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
  return (
    <>
      <FieldPair>
        {place("fromPlace", c.from, "Göcek")}
        {place("toPlace", c.to, "Marmaris")}
      </FieldPair>
      <FieldPair short>
        <DayField parts={parts} label={c.left} />
        {time("startsAt", c.leftAt)}
      </FieldPair>
      <FieldPair short>
        <Field label={c.arrived}>
          {(control) => (
            <input
              {...control}
              type="date"
              value={form.endsOn}
              min={form.day}
              disabled={disabled}
              onChange={(event) => set("endsOn", event.target.value)}
            />
          )}
        </Field>
        {time("endsAt", c.arrivedAt)}
      </FieldPair>
      <FieldPair short>
        <Field label={c.distance} error={problem("distance")}>
          {(control) => (
            <NumberInput
              control={control}
              value={form.distance}
              unit={language === "tr" ? "mil" : "nm"}
              disabled={disabled}
              onChange={(distance) => set("distance", distance)}
            />
          )}
        </Field>
        <Field label={c.people} error={problem("people")}>
          {(control) => (
            <NumberInput
              control={control}
              value={form.people}
              whole
              disabled={disabled}
              onChange={(people) => set("people", people)}
            />
          )}
        </Field>
      </FieldPair>
      <MoreFields label={c.more} open={more} onToggle={onMore}>
        <FieldPair>
          {scale("wind", c.wind, windNames[language])}
          <Field label={c.windFrom} optional>
            {(control) => (
              <select
                {...control}
                value={form.windFrom}
                disabled={disabled}
                onChange={(event) => set("windFrom", event.target.value)}
              >
                <option value="">{c.unknown}</option>
                {windDirections.map((direction) => (
                  <option key={direction} value={direction}>
                    {directionLabel(direction, language)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </FieldPair>
        {scale("sea", c.sea, seaNames[language])}
        {machines.map(({ id, name, hours }) => (
          <Field
            key={id}
            label={c.hours(name)}
            hint={c.last(formatNumber(hours, language))}
            error={problem(`hours-${id}`)}
            optional
          >
            {(control) => (
              <NumberInput
                control={control}
                value={form.hours[id] || ""}
                unit={c.hoursUnit}
                disabled={disabled}
                onChange={(shown) =>
                  set("hours", { ...form.hours, [id]: shown })
                }
              />
            )}
          </Field>
        ))}
      </MoreFields>
    </>
  );
}
