"use client";

import { Check, Plus, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { searchText } from "../../lib/searchText";
import { useLanguage } from "../LanguageProvider";
import { Button } from "./Button";
import { Dialog } from "./Dialog";
import { SearchInput } from "./Form";
import { EmptyState } from "./State";
import styles from "./ui.module.css";

type Choice<T extends string> = { value: T; label: string };

// More than this would fill the page; they move into a window of their own.
const maximumOpenChoices = 12;

/**
 * Several answers to one question. A short list can be tapped right away, a
 * long one opens in a window and leaves the chosen answers on the page.
 */
export function Choices<T extends string>({
  label,
  hint,
  options,
  value,
  maximum = options.length,
  open: allOpen = options.length <= maximumOpenChoices,
  disabled,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  options: ReadonlyArray<Choice<T>>;
  value: readonly T[];
  maximum?: number;
  /** Shows a long list right away, where there is room for it. */
  open?: boolean;
  disabled?: boolean;
  onChange: (value: T[]) => void;
}) {
  const id = useId();
  const { language } = useLanguage();
  const tr = language === "tr";
  const [open, setOpen] = useState(false);
  // In the order of the list, whatever was tapped first. An answer that is no
  // longer on the list does not count, and goes with the next tap.
  const answers = options.map((option) => option.value);
  const chosen = answers.filter((answer) => value.includes(answer));
  const full = chosen.length >= maximum;

  function toggle(choice: T) {
    onChange(
      answers.filter(
        (answer) => chosen.includes(answer) !== (answer === choice),
      ),
    );
  }

  // The window stands beside the field, so that it does not take on its look.
  return (
    <>
      <div
        className={styles.field}
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
      >
        <span id={`${id}-label`} className={styles.fieldLabel}>
          {label}
        </span>
        {hint ? (
          <p id={`${id}-hint`} className={styles.hint}>
            {hint}
          </p>
        ) : null}
        <div className={styles.chips}>
          {allOpen ? (
            options.map((option) => {
              const pressed = chosen.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  className={styles.chip}
                  aria-pressed={pressed}
                  disabled={disabled || (full && !pressed)}
                  onClick={() => toggle(option.value)}
                >
                  {pressed ? <Check aria-hidden /> : null}
                  {option.label}
                </button>
              );
            })
          ) : (
            <>
              {options
                .filter((option) => chosen.includes(option.value))
                .map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={styles.chip}
                    data-chosen
                    disabled={disabled}
                    aria-label={
                      tr ? `${option.label}: kaldır` : `Remove ${option.label}`
                    }
                    onClick={() => toggle(option.value)}
                  >
                    {option.label}
                    <X aria-hidden />
                  </button>
                ))}
              <button
                type="button"
                className={styles.chip}
                data-add
                disabled={disabled}
                aria-label={tr ? `${label}: seç` : `Choose ${label}`}
                onClick={() => setOpen(true)}
              >
                <Plus aria-hidden />
                {chosen.length
                  ? tr
                    ? "Değiştir"
                    : "Change"
                  : tr
                    ? "Seç"
                    : "Choose"}
              </button>
            </>
          )}
        </div>
      </div>
      {open ? (
        <ChoicesDialog
          label={label}
          options={options}
          value={chosen}
          maximum={maximum}
          onToggle={toggle}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function ChoicesDialog<T extends string>({
  label,
  options,
  value,
  maximum,
  onToggle,
  onClose,
}: {
  label: string;
  options: ReadonlyArray<Choice<T>>;
  value: readonly T[];
  maximum: number;
  onToggle: (choice: T) => void;
  onClose: () => void;
}) {
  const { language } = useLanguage();
  const tr = language === "tr";
  const [search, setSearch] = useState("");
  const wanted = searchText(search);
  const shown = options.filter((option) =>
    searchText(option.label).includes(wanted),
  );
  const limited = maximum < options.length;
  const full = value.length >= maximum;
  return (
    <Dialog
      title={label}
      description={
        limited
          ? tr
            ? `En fazla ${maximum} tane seçebilirsiniz.`
            : `You can choose up to ${maximum}.`
          : undefined
      }
      onClose={onClose}
      footer={
        <>
          <span className={styles.choiceCount} role="status">
            {limited
              ? tr
                ? `${value.length} / ${maximum} seçildi`
                : `${value.length} of ${maximum} chosen`
              : tr
                ? `${value.length} seçildi`
                : `${value.length} chosen`}
          </span>
          <Button tone="primary" onClick={onClose}>
            {tr ? "Tamam" : "Done"}
          </Button>
        </>
      }
    >
      <SearchInput
        label={tr ? "Ara" : "Search"}
        value={search}
        onChange={setSearch}
      />
      {shown.length ? (
        <div className={styles.choiceList}>
          {shown.map((option) => {
            const chosen = value.includes(option.value);
            return (
              <label key={option.value} className={styles.choice}>
                <input
                  type="checkbox"
                  checked={chosen}
                  disabled={full && !chosen}
                  onChange={() => onToggle(option.value)}
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
      ) : (
        <EmptyState title={tr ? "Sonuç bulunamadı" : "Nothing found"} />
      )}
    </Dialog>
  );
}
