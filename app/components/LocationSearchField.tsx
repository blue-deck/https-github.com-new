"use client";

import { MapPin } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { useLocationSuggestions } from "../lib/useLocationSuggestions";
import { useCombobox } from "./ui/useCombobox";

export type LocationSearchFieldProps = {
  label: ReactNode;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  searchingText: string;
  noResultsText: string;
  resultsText?: string;
  disabled?: boolean;
  required?: boolean;
  maxLength?: number;
  className?: string;
  labelClassName?: string;
  inputClassName?: string;
  popupClassName?: string;
  popupListClassName?: string;
};

const defaultLabelClassName =
  "mb-1.5 block select-text text-xs font-semibold leading-4 text-slate-700";
const defaultInputClassName =
  "h-full min-w-0 flex-1 px-3 py-0 text-base font-medium text-slate-950 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-65 sm:text-sm";

export function LocationSearchField({
  label,
  ariaLabel,
  value,
  onChange,
  placeholder,
  searchingText,
  noResultsText,
  resultsText = "location options available.",
  disabled = false,
  required = false,
  maxLength,
  className = "",
  labelClassName = defaultLabelClassName,
  inputClassName = defaultInputClassName,
  popupClassName = "",
  popupListClassName = "",
}: LocationSearchFieldProps) {
  const id = useId();
  // A place that is already there needs no suggestions until it is changed.
  const [typing, setTyping] = useState(false);
  const { suggestions, searching, complete } = useLocationSuggestions(
    value,
    typing && !disabled,
  );
  const box = useCombobox({
    count: suggestions.length,
    onSelect: (index) => {
      const place = suggestions[index].label;
      setTyping(false);
      onChange(maxLength === undefined ? place : place.slice(0, maxLength));
    },
    onClose: () => setTyping(false),
  });
  const noResults = complete && suggestions.length === 0;
  const statusText = !box.open
    ? ""
    : searching
      ? searchingText
      : noResults
        ? noResultsText
        : suggestions.length > 0
          ? `${suggestions.length} ${resultsText}`
          : "";

  return (
    <div className={`block ${className}`} {...box.area}>
      <label htmlFor={`${id}-location`} className={labelClassName}>
        {label}
      </label>
      <div className="flex h-12 overflow-hidden rounded-xl border border-slate-200 bg-white transition focus-within:border-cyan-500 focus-within:ring-2 focus-within:ring-cyan-500/15">
        <span className="flex items-center pl-3 text-cyan-700">
          <MapPin className="h-4 w-4" aria-hidden />
        </span>
        <input
          {...box.input}
          id={`${id}-location`}
          aria-describedby={`${id}-status`}
          value={value}
          required={required}
          disabled={disabled}
          maxLength={maxLength}
          onChange={(event) => {
            setTyping(true);
            onChange(event.target.value);
            box.show();
          }}
          placeholder={placeholder}
          className={inputClassName}
        />
      </div>

      {box.open && (searching || noResults || suggestions.length > 0) ? (
        <div
          className={`mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 ${popupClassName}`.trim()}
        >
          {suggestions.length > 0 ? (
            <div
              {...box.list}
              className={popupListClassName}
              aria-label={
                ariaLabel || (typeof label === "string" ? label : placeholder)
              }
            >
              {suggestions.map((location, index) => (
                <button
                  {...box.option(index)}
                  key={location.key}
                  type="button"
                  tabIndex={-1}
                  className={`block w-full border-b border-slate-100 px-3 py-2 text-left text-sm text-slate-700 last:border-b-0 hover:bg-cyan-50 ${
                    box.active === index ? "bg-cyan-50" : ""
                  }`}
                >
                  <span
                    data-i18n-ignore
                    className="block font-semibold text-slate-900"
                  >
                    {location.label}
                  </span>
                  {location.detail ? (
                    <span
                      data-i18n-ignore
                      className="block text-xs text-slate-500"
                    >
                      {location.detail}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : (
            <p className="px-3 py-2 text-sm text-slate-500">
              {searching ? searchingText : noResultsText}
            </p>
          )}
        </div>
      ) : null}

      <span
        id={`${id}-status`}
        className="sr-only"
        role="status"
        aria-live="polite"
      >
        {statusText}
      </span>
    </div>
  );
}
