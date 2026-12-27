"use client";

import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";
import type { FieldControl } from "./Form";
import styles from "./ui.module.css";
import { useCombobox } from "./useCombobox";

export type ComboboxOption = {
  key: string;
  label: string;
  detail?: string;
  /** A flag or an icon before the name. */
  mark?: ReactNode;
};

/** A text field that suggests something while typing. Use it in a <Field>. */
export function Combobox({
  control,
  value,
  placeholder,
  mark,
  options,
  message = "",
  firstIsActive,
  maxLength,
  disabled,
  onType,
  onSelect,
  onOpen,
  onClose,
  clear,
}: {
  control: FieldControl;
  value: string;
  placeholder?: string;
  mark?: ReactNode;
  options: readonly ComboboxOption[];
  /** Shown instead of suggestions, such as "Nothing found". */
  message?: string;
  firstIsActive?: boolean;
  maxLength?: number;
  disabled?: boolean;
  onType: (text: string) => void;
  onSelect: (index: number) => void;
  onOpen?: () => void;
  onClose?: () => void;
  clear?: { label: string; onClear: () => void };
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const quiet = useRef(false);
  const box = useCombobox({
    count: options.length,
    firstIsActive,
    onSelect,
    onClose,
  });

  function open() {
    if (box.open || quiet.current) return;
    onOpen?.();
    box.show();
  }

  return (
    <div className={styles.combobox} {...box.area}>
      {mark ? (
        <span className={styles.comboboxMark} aria-hidden>
          {mark}
        </span>
      ) : null}
      <input
        ref={inputRef}
        {...control}
        {...box.input}
        type="text"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        data-marked={mark ? true : undefined}
        onFocus={open}
        onClick={open}
        onChange={(event) => {
          onType(event.target.value);
          box.show();
        }}
      />
      {clear && !disabled ? (
        <button
          type="button"
          className={styles.comboboxClear}
          aria-label={clear.label}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            clear.onClear();
            if (event.detail) return;
            // This button goes away now. A keyboard continues in the field.
            quiet.current = true;
            inputRef.current?.focus();
            quiet.current = false;
          }}
        >
          <X size={17} aria-hidden />
        </button>
      ) : null}
      {box.open && !disabled && (options.length || message) ? (
        <div className={styles.comboboxPopup}>
          {options.length ? (
            <ul {...box.list}>
              {options.map((option, index) => (
                <li
                  key={option.key}
                  {...box.option(index)}
                  className={styles.comboboxOption}
                >
                  {option.mark ? <span aria-hidden>{option.mark}</span> : null}
                  <span>
                    {option.label}
                    {option.detail ? <small>{option.detail}</small> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>{message}</p>
          )}
        </div>
      ) : null}
      <span className={styles.srOnly} role="status">
        {box.open && !options.length ? message : ""}
      </span>
    </div>
  );
}
