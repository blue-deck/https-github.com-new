"use client";

import { ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useLanguage } from "../LanguageProvider";
import styles from "./ui.module.css";

export type FieldControl = {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
};

/** A labelled control. The child receives what ties it to label and errors. */
export function Field({
  label,
  hint,
  error,
  optional,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  children: (control: FieldControl) => ReactNode;
}) {
  const id = useId();
  const describedBy =
    [hint ? `${id}-hint` : "", error ? `${id}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className={styles.field} data-invalid={error ? true : undefined}>
      <label htmlFor={id}>
        <span>{label}</span>
        {optional ? <Optional /> : null}
      </label>
      {children({
        id,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : undefined,
      })}
      {hint ? (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className={styles.fieldError}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Optional() {
  const { language } = useLanguage();
  return (
    <span className={styles.optional}>
      {language === "tr" ? "İsteğe bağlı" : "Optional"}
    </span>
  );
}

/** A label above something that is not a single input, such as <Segments>. */
export function FieldGroup({
  label,
  hint,
  optional,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>
        <span>{label}</span>
        {optional ? <Optional /> : null}
      </span>
      <div className={styles.groupBody}>{children}</div>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
    </div>
  );
}

/** Controls that make one answer, such as an amount and its currency. */
export function InputGroup({
  parts = 2,
  children,
}: {
  parts?: 2 | 3;
  children: ReactNode;
}) {
  return (
    <div className={styles.inputGroup} data-parts={parts}>
      {children}
    </div>
  );
}

export function Fields({ children }: { children: ReactNode }) {
  return <div className={styles.form}>{children}</div>;
}

/** Fields that few people need. One tap shows them. */
export function MoreFields({
  label,
  open,
  onToggle,
  children,
}: {
  label: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details
      className={styles.moreFields}
      open={open}
      onToggle={(event) => {
        if (event.target === event.currentTarget) {
          onToggle(event.currentTarget.open);
        }
      }}
    >
      <summary>
        {label}
        <ChevronDown size={18} aria-hidden />
      </summary>
      <Fields>{children}</Fields>
    </details>
  );
}

/** Two fields side by side; on a phone only when both are short. */
export function FieldPair({
  short,
  children,
}: {
  short?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={styles.fieldGrid} data-short={short}>
      {children}
    </div>
  );
}

/**
 * The buttons at the end of a form on a page. Those of a long one stay in
 * view: they then stand directly in the <form>, below everything else.
 */
export function FormActions({
  stay,
  children,
}: {
  stay?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={styles.formActions} data-bottom-bar={stay}>
      {children}
    </div>
  );
}

/**
 * The reason why a form was not saved. It takes the focus when it appears.
 * `action` is a link to what can be done about it.
 */
export function FormError({
  message,
  action,
}: {
  message: string;
  action?: ReactNode;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  return message ? (
    <p ref={ref} role="alert" tabIndex={-1} className={styles.formError}>
      {message}
      {action ? <> {action}</> : null}
    </p>
  ) : null;
}

/** A wish or a consent that goes with a form. */
export function Checkbox({
  name,
  hint,
  error,
  checked,
  onChange,
  children,
}: {
  name: string;
  hint?: ReactNode;
  error?: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className={styles.checkbox}>
      <label>
        <input
          type="checkbox"
          name={name}
          checked={checked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={
            onChange && ((event) => onChange(event.currentTarget.checked))
          }
        />
        <span>
          {children}
          {hint ? <small>{hint}</small> : null}
        </span>
      </label>
      {error ? (
        <p id={`${id}-error`} className={styles.fieldError}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Switch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.switchRow}>
      <span className={styles.switchText}>
        <strong>{label}</strong>
        {hint ? <small>{hint}</small> : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        className={styles.switch}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

/** One answer out of a few that each need a line of explanation. */
export function OptionList<T extends string>({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string; detail?: ReactNode }>;
  value: T | null;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className={styles.optionList} disabled={disabled}>
      <legend className={styles.srOnly}>{label}</legend>
      {options.map((option) => (
        <label key={option.value} className={styles.choice}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          <span className={styles.switchText}>
            <strong>{option.label}</strong>
            {option.detail ? <small>{option.detail}</small> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Narrows the list below while somebody types. */
export function SearchInput({
  name,
  label,
  value,
  onChange,
}: {
  name?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.search}>
      <Search size={18} aria-hidden />
      <input
        type="search"
        name={name}
        value={value}
        placeholder={label}
        aria-label={label}
        maxLength={120}
        autoComplete="off"
        enterKeyHint="search"
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

/** A handful of choices next to each other; exactly one is always chosen. */
export function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{
    value: T;
    label: string;
    count?: number;
    /** When the label is written in a language of its own. */
    lang?: string;
  }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.segments} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          lang={option.lang}
          className={styles.segment}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count !== undefined ? (
            <span className={styles.segmentCount}>{option.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
