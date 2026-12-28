"use client";

import {
  canonicalPosition,
  positionOptionGroups,
  positionTitles,
} from "../lib/yachtOperations";
import { departmentLabel, positionLabel } from "../lib/yachtLabels";
import { useLanguage } from "./LanguageProvider";
import type { FieldControl } from "./ui/Form";

const listed = new Set(positionTitles);

/** Every job on a yacht, by department. Use it inside a <Field>. */
export function PositionSelect({
  control,
  name,
  value,
  onChange,
  placeholder,
  required,
  disabled,
  autoFocus,
  className,
}: {
  control: Partial<FieldControl>;
  name?: string;
  value: string;
  onChange: (position: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  const { language } = useLanguage();
  const selected = canonicalPosition(value);
  return (
    <select
      {...control}
      name={name}
      data-autofocus={autoFocus || undefined}
      data-i18n-ignore
      value={selected}
      required={required}
      disabled={disabled}
      className={className}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="" disabled>
        {placeholder || (language === "tr" ? "Seçin" : "Select")}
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
