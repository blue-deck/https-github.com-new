"use client";

import { useLanguage } from "../LanguageProvider";
import { InputGroup, type FieldControl } from "./Form";

const copy = {
  en: { month: "Month", year: "Year" },
  tr: { month: "Ay", year: "Yıl" },
} as const;

const months = Array.from({ length: 12 }, (_, index) =>
  String(index + 1).padStart(2, "0"),
);

/**
 * A month of a year, "2024-03". Until both are chosen one side is missing:
 * "2024-" or "-03". Use it in a <Field>.
 */
export function MonthField({
  control,
  label,
  value,
  years,
  disabled,
  onChange,
}: {
  control: FieldControl;
  /** The label of the field, for both of its lists. */
  label: string;
  value: string;
  years: { first: number; last: number };
  disabled?: boolean;
  onChange: (month: string) => void;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [year = "", month = ""] = value.split("-");
  const nameOf = new Intl.DateTimeFormat(language, {
    month: "long",
    timeZone: "UTC",
  });
  const listed = Array.from({ length: years.last - years.first + 1 }, (_, i) =>
    String(years.last - i),
  );
  return (
    <InputGroup>
      <select
        {...control}
        aria-label={`${label}: ${c.month}`}
        value={month}
        disabled={disabled}
        onChange={(event) => onChange(`${year}-${event.target.value}`)}
      >
        <option value="" disabled>
          {c.month}
        </option>
        {months.map((number) => (
          <option key={number} value={number}>
            {nameOf.format(Date.parse(`2024-${number}-15`))}
          </option>
        ))}
      </select>
      <select
        aria-label={`${label}: ${c.year}`}
        aria-invalid={control["aria-invalid"]}
        value={year}
        disabled={disabled}
        onChange={(event) => onChange(`${event.target.value}-${month}`)}
      >
        <option value="" disabled>
          {c.year}
        </option>
        {year && !listed.includes(year) ? (
          <option value={year}>{year}</option>
        ) : null}
        {listed.map((number) => (
          <option key={number} value={number}>
            {number}
          </option>
        ))}
      </select>
    </InputGroup>
  );
}
