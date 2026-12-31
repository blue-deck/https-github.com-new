"use client";

import { FormDialog, textsFor } from "../../../../components/FormDialog";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Field } from "../../../../components/ui/Form";
import { NumberInput } from "../../../../components/ui/NumberInput";
import { localDay } from "../../../../lib/checklists";
import { formatShortDay } from "../../../../lib/dates";
import { memberApi } from "../../../../lib/memberApi";
import { formatNumber, numberFrom, numberText } from "../../../../lib/numbers";
import { maximumHours, type Equipment } from "../../../../lib/yachtCare";

const copy = {
  en: {
    title: "Running hours",
    description: "Enter what the hour meters show now.",
    unit: "hours",
    since: (day: string) => `Written down on ${day}`,
    wrong: "Enter a number, such as 1240.5.",
    less: (before: string) =>
      `It was ${before} before. If the meter was replaced, edit the equipment.`,
    saved: "Hours saved.",
  },
  tr: {
    title: "Çalışma saatleri",
    description: "Saat sayaçlarında şu anda yazan değerleri girin.",
    unit: "saat",
    since: (day: string) => `${day} tarihinde yazıldı`,
    wrong: "Bir sayı yazın, örneğin 1240,5.",
    less: (before: string) =>
      `Önceki değer ${before} idi. Sayaç değiştiyse ekipmanı düzenleyin.`,
    saved: "Saatler kaydedildi.",
  },
} as const;

/** What the hour meters show, all of them at once. */
export function HoursDialog({
  yachtId,
  equipment,
  onClose,
  onSaved,
}: {
  yachtId: string;
  /** Only what has an hour meter. */
  equipment: readonly Equipment[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const before = new Map(equipment.map(({ id, hours }) => [id, hours || 0]));
  const isWrong = (id: string, text: string) => {
    const shown = numberFrom(text, language);
    return typeof shown !== "number" || shown > maximumHours
      ? c.wrong
      : shown < before.get(id)!
        ? c.less(formatNumber(before.get(id)!, language))
        : "";
  };
  return (
    <FormDialog<Record<string, string>>
      title={c.title}
      description={c.description}
      start={Object.fromEntries(
        equipment.map(({ id, hours }) => [id, numberText(hours, language)]),
      )}
      check={(form) => {
        const wrong = Object.entries(form).filter(([id, text]) =>
          isWrong(id, text),
        );
        return textsFor(
          wrong.map(([id]) => id),
          Object.fromEntries(
            wrong.map(([id, text]) => [id, isWrong(id, text)]),
          ),
        );
      }}
      send={async (_, changed) => {
        await memberApi(`/api/yachts/${yachtId}/maintenance/hours`, {
          method: "PUT",
          body: {
            day: localDay(),
            hours: Object.fromEntries(
              Object.entries(changed).map(([id, text]) => [
                id,
                numberFrom(text || "", language),
              ]),
            ),
          },
        });
        onSaved();
      }}
      done={c.saved}
      onClose={onClose}
    >
      {({ form, set, problem, disabled }) =>
        equipment.map(({ id, name, hoursOn }) => (
          <Field
            key={id}
            label={name}
            hint={
              hoursOn ? c.since(formatShortDay(hoursOn, language)) : undefined
            }
            error={problem(id)}
          >
            {(control) => (
              <NumberInput
                control={control}
                value={form[id]}
                unit={c.unit}
                disabled={disabled}
                onChange={(hours) => set(id, hours)}
              />
            )}
          </Field>
        ))
      }
    </FormDialog>
  );
}
