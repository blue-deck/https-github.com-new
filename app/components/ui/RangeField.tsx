"use client";

import { useId, type CSSProperties } from "react";
import { useLanguage } from "../LanguageProvider";
import styles from "./RangeField.module.css";
import { FieldGroup } from "./Form";

type Range = { from: number | null; to: number | null };

/**
 * "From … to …" with two handles on one line. A handle at its end stands for
 * no limit on that side, and then nothing is chosen (null).
 */
export function RangeField({
  label,
  unit = "",
  minimum,
  maximum,
  step = 1,
  value,
  onChange,
}: {
  label: string;
  unit?: string;
  minimum: number;
  maximum: number;
  step?: number;
  value: Range;
  onChange: (value: Range) => void;
}) {
  const id = useId();
  const tr = useLanguage().language === "tr";
  const from = value.from ?? minimum;
  const to = value.to ?? maximum;
  const place = (number: number) =>
    (number - minimum) / Math.max(1, maximum - minimum);
  const written = (number: number) =>
    unit ? `${number} ${unit}` : `${number}`;

  function choose(next: { from: number; to: number }) {
    onChange({
      from: next.from <= minimum ? null : next.from,
      to: next.to >= maximum ? null : next.to,
    });
  }

  return (
    <FieldGroup
      label={
        <span className={styles.label}>
          {label}
          <output htmlFor={`${id}-from ${id}-to`}>
            {value.from === null && value.to === null
              ? tr
                ? "Fark etmez"
                : "Any"
              : value.from === null
                ? tr
                  ? `En fazla ${written(to)}`
                  : `Up to ${written(to)}`
                : value.to === null
                  ? tr
                    ? `En az ${written(from)}`
                    : `At least ${written(from)}`
                  : from === to
                    ? written(from)
                    : `${from}–${written(to)}`}
          </output>
        </span>
      }
    >
      <div
        className={styles.range}
        style={{ "--from": place(from), "--to": place(to) } as CSSProperties}
      >
        <input
          id={`${id}-from`}
          type="range"
          aria-label={tr ? `${label}: en az` : `${label}: at least`}
          aria-valuetext={
            value.from === null
              ? tr
                ? "Sınır yok"
                : "No limit"
              : written(from)
          }
          min={minimum}
          max={maximum}
          step={step}
          value={from}
          // Both at the upper end: only this one can still be moved.
          data-above={from >= maximum || undefined}
          onChange={(event) =>
            choose({ from: Math.min(Number(event.target.value), to), to })
          }
        />
        <input
          id={`${id}-to`}
          type="range"
          aria-label={tr ? `${label}: en fazla` : `${label}: up to`}
          aria-valuetext={
            value.to === null ? (tr ? "Sınır yok" : "No limit") : written(to)
          }
          min={minimum}
          max={maximum}
          step={step}
          value={to}
          onChange={(event) =>
            choose({ from, to: Math.max(Number(event.target.value), from) })
          }
        />
      </div>
    </FieldGroup>
  );
}
