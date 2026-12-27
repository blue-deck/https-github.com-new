"use client";

import {
  canonicalPosition,
  positionOptionGroups,
} from "../lib/yachtOperations";
import { departmentLabel, positionLabel } from "../lib/yachtLabels";
import { useLanguage } from "./LanguageProvider";
import type { FieldControl } from "./ui/Form";

const listed = new Set(
  positionOptionGroups.flatMap((group) => group.positions),
);

/** Every job on a yacht, by department. Use it inside a <Field>. */
export function PositionSelect({
  control,
  value,
  onChange,
  disabled,
  autoFocus,
}: {
  control: FieldControl;
  value: string;
  onChange: (position: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const { language } = useLanguage();
  const selected = canonicalPosition(value);
  return (
    <select
      {...control}
      data-autofocus={autoFocus || undefined}
      value={selected}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="" disabled>
        {language === "tr" ? "Seçin" : "Select"}
      </option>
      {selected && !listed.has(selected) ? (
        <option value={selected}>{positionLabel(selected, language)}</option>
      ) : null}
      {positionOptionGroups.map((group) => (
        <optgroup
          key={group.department}
          label={departmentLabel(group.department, language)}
        >
          {group.positions.map((position) => (
            <option key={position} value={position}>
              {positionLabel(position, language)}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
