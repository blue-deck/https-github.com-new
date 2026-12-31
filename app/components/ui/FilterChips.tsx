"use client";

import styles from "./ui.module.css";

/** Narrows a list to one kind of thing. One row that moves sideways. */
export function FilterChips<T extends string>({
  label,
  all,
  options,
  value,
  onChange,
}: {
  label: string;
  /** What shows everything, such as "All". */
  all: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  onChange: (value: T | null) => void;
}) {
  return (
    <div className={styles.filterChips} role="group" aria-label={label}>
      {[{ value: null, label: all }, ...options].map((option) => (
        <button
          key={option.value || ""}
          type="button"
          className={styles.chip}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
