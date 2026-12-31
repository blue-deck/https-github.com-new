"use client";

import type { FieldControl } from "./Form";
import styles from "./ui.module.css";

/**
 * A field for an amount with its unit, such as 1.240,5 hours. It keeps what
 * was typed; numberFrom() says what it means. Use it in a <Field>.
 */
export function NumberInput({
  control,
  value,
  unit,
  placeholder,
  whole,
  disabled,
  onChange,
}: {
  control: FieldControl;
  value: string;
  unit?: string;
  placeholder?: string;
  /** Without decimals, so that a phone shows only digits. */
  whole?: boolean;
  disabled?: boolean;
  onChange: (text: string) => void;
}) {
  return (
    <span className={styles.amount}>
      <input
        {...control}
        type="text"
        inputMode={whole ? "numeric" : "decimal"}
        value={value}
        placeholder={placeholder}
        maxLength={16}
        disabled={disabled}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => onChange(event.target.value)}
      />
      {unit ? <span aria-hidden>{unit}</span> : null}
    </span>
  );
}
