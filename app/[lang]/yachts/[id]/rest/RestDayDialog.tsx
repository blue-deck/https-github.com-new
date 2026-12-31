"use client";

import { Plus, Trash2 } from "lucide-react";
import { FormDialog, textsFor } from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { IconButton, TextButton } from "../../../../components/ui/Button";
import { Field, FieldGroup } from "../../../../components/ui/Form";
import { ActionRow } from "../../../../components/ui/Page";
import { memberApi } from "../../../../lib/memberApi";
import {
  clockOf,
  halfHours,
  restOf,
  workOf,
  workPeriods,
  type RestMonth,
} from "../../../../lib/restHours";
import { restHoursText, weekdayText } from "../../../../lib/restTexts";
import { dayAfter } from "../../../../lib/yachtCare";
import { RestBar } from "./RestBar";
import styles from "./rest.module.css";

const copy = {
  en: {
    title: "Hours of work",
    worked: "When did you work?",
    workedOf: (name: string) => `When did ${name} work?`,
    from: "From",
    to: "To",
    add: "Add hours",
    remove: "Remove these hours",
    before: "As the day before",
    off: "Day off",
    none: "No work on this day.",
    rest: (hours: string) => `${hours} of rest`,
    wrong:
      "The end has to be later than the beginning. Write work past midnight on both days: until 24:00, and from 00:00 on the next one.",
    note: "Note",
    noteExample: "Late arrival after the charter",
    saved: "Hours saved.",
  },
  tr: {
    title: "Çalışma saatleri",
    worked: "Ne zaman çalıştınız?",
    workedOf: (name: string) => `${name} ne zaman çalıştı?`,
    from: "Başlangıç",
    to: "Bitiş",
    add: "Saat ekle",
    remove: "Bu saatleri kaldır",
    before: "Önceki günle aynı",
    off: "Çalışmadım",
    none: "Bu gün çalışma yok.",
    rest: (hours: string) => `${hours} dinlenme`,
    wrong:
      "Bitiş, başlangıçtan sonra olmalı. Gece yarısını geçen çalışmayı iki güne yazın: ilk gün 24:00’e kadar, ertesi gün 00:00’dan başlayarak.",
    note: "Not",
    noteExample: "Charter dönüşü geç bağlandık",
    saved: "Saatler kaydedildi.",
  },
} as const;

type DayForm = { periods: Array<{ from: number; to: number }>; note: string };

const usualDay = [
  { from: 16, to: 24 },
  { from: 26, to: 34 },
];
const clock = Array.from({ length: halfHours + 1 }, (_, index) => index);

/** Writes down when somebody worked on one day; the rest of it was rest. */
export function RestDayDialog({
  yachtId,
  person,
  day,
  onClose,
  onSaved,
}: {
  yachtId: string;
  person: RestMonth;
  day: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const written = person.days.find((entry) => entry.day === day);
  const before = person.days.find((entry) => entry.day === dayAfter(day, -1));
  return (
    <FormDialog<DayForm>
      title={c.title}
      description={weekdayText(day, language)}
      start={{
        // Most days are like the one before.
        periods: written
          ? workPeriods(written.work)
          : before
            ? workPeriods(before.work)
            : usualDay,
        note: written?.note || "",
      }}
      check={({ periods }) =>
        textsFor(
          periods.some(({ from, to }) => to <= from) ? ["periods"] : [],
          { periods: c.wrong },
        )
      }
      send={async ({ periods, note }) => {
        await memberApi(`/api/yachts/${yachtId}/rest`, {
          method: "PUT",
          body: {
            profileId: person.profileId,
            days: [{ day, work: workOf(periods), note }],
          },
        });
        onSaved();
      }}
      alwaysSend={!written}
      done={c.saved}
      onClose={onClose}
    >
      {({ form: { periods, note }, set, problem, disabled }) => {
        const work = workOf(periods.filter(({ from, to }) => to > from));
        const change = (index: number, news: Partial<DayForm["periods"][0]>) =>
          set(
            "periods",
            periods.map((period, at) =>
              at === index ? { ...period, ...news } : period,
            ),
          );
        const wrong = problem("periods");
        return (
          <>
            <div className={styles.preview} role="status">
              <RestBar work={work} />
              <span className={styles.scale} aria-hidden>
                {["00", "06", "12", "18", "24"].map((hour) => (
                  <span key={hour}>{hour}</span>
                ))}
              </span>
              {c.rest(restHoursText(restOf(work), language))}
            </div>
            <FieldGroup label={c.worked} hint={periods.length ? "" : c.none}>
              {periods.map((period, index) => (
                <div key={index} className={styles.period}>
                  {(["from", "to"] as const).map((end) => [
                    end === "to" ? <span key="–">–</span> : null,
                    <select
                      key={end}
                      aria-label={`${end === "from" ? c.from : c.to} ${index + 1}`}
                      aria-invalid={
                        wrong && period.to <= period.from ? true : undefined
                      }
                      value={period[end]}
                      disabled={disabled}
                      onChange={(event) =>
                        change(index, { [end]: Number(event.target.value) })
                      }
                    >
                      {(end === "from"
                        ? clock.slice(0, -1)
                        : clock.slice(1)
                      ).map((halfHour) => (
                        <option key={halfHour} value={halfHour}>
                          {clockOf(halfHour)}
                        </option>
                      ))}
                    </select>,
                  ])}
                  <IconButton
                    icon={Trash2}
                    label={c.remove}
                    disabled={disabled}
                    onClick={() =>
                      set(
                        "periods",
                        periods.filter((_, at) => at !== index),
                      )
                    }
                  />
                </div>
              ))}
              {wrong ? <p role="alert">{wrong}</p> : null}
              <ActionRow>
                <TextButton
                  icon={Plus}
                  disabled={disabled || periods.length >= 12}
                  onClick={() => {
                    const last = periods.at(-1)?.to ?? 14;
                    const from = Math.min(last + 2, halfHours - 2);
                    set("periods", [
                      ...periods,
                      { from, to: Math.min(from + 4, halfHours) },
                    ]);
                  }}
                >
                  {c.add}
                </TextButton>
                {before ? (
                  <TextButton
                    disabled={disabled}
                    onClick={() => set("periods", workPeriods(before.work))}
                  >
                    {c.before}
                  </TextButton>
                ) : null}
                {periods.length ? (
                  <TextButton
                    disabled={disabled}
                    onClick={() => set("periods", [])}
                  >
                    {c.off}
                  </TextButton>
                ) : null}
              </ActionRow>
            </FieldGroup>
            <Field label={c.note} optional>
              {(control) => (
                <input
                  {...control}
                  value={note}
                  placeholder={c.noteExample}
                  maxLength={500}
                  disabled={disabled}
                  onChange={(event) => set("note", event.target.value)}
                />
              )}
            </Field>
          </>
        );
      }}
    </FormDialog>
  );
}
