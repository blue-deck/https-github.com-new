"use client";

import {
  ArrowDown,
  ArrowUp,
  RefreshCw,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type RefObject,
} from "react";
import { DateTextField } from "../../../../components/DateTextField";
import type { Language } from "../../../../lib/languages";
import {
  cleanImoField,
  IMO_CREW_LIST_MAX_FIELD_LENGTH,
  normalizeImoGender,
  type ImoCrewListDraft,
  type ImoCrewRow,
} from "../../../../lib/imoCrewList";
import {
  IMO_CREW_LIST_COLUMNS,
  IMO_CREW_LIST_CONTENT_WIDTH,
  IMO_CREW_LIST_DOCUMENT_COLUMN_INDEX,
  IMO_CREW_LIST_DOCUMENT_GROUP_LABEL,
  IMO_CREW_LIST_SIGNATURE_LABEL,
} from "../../../../lib/imoCrewListLayout";
import styles from "./imoCrewList.module.css";

// The form itself is an official English document in both languages; only the
// help around it is translated.

type VoyageKey = Exclude<keyof ImoCrewListDraft["voyage"], "movement">;
type CrewKey = Exclude<keyof ImoCrewRow, "id">;

export type SheetCell = {
  id: string;
  label: string;
  context: string;
  value: string;
  date: boolean;
  gender?: boolean;
  key: VoyageKey | CrewKey;
  /** Set for a cell in the crew table. */
  rowId?: string;
};

export type RowAction = "up" | "down" | "update" | "remove";

const crewLabels: Partial<Record<CrewKey, string>> = {
  documentType: "Document type",
  documentNumber: "Document number",
  documentExpiry: "Expiry date",
};
const crewDates: CrewKey[] = ["dateOfBirth", "documentExpiry"];
const crewColumns = IMO_CREW_LIST_COLUMNS.slice(1) as unknown as Array<{
  key: CrewKey;
  label: string;
}>;

type VoyageField = {
  key: VoyageKey;
  label: string;
  date?: boolean;
  fraction: number;
};
const voyageBands: VoyageField[][] = [
  [
    { key: "shipName", label: "1.1 Name of ship", fraction: 40 },
    { key: "imoNumber", label: "1.2 IMO number", fraction: 20 },
    { key: "callSign", label: "1.3 Call sign", fraction: 20 },
    { key: "voyageNumber", label: "1.4 Voyage number", fraction: 20 },
  ],
  [
    {
      key: "portOfArrivalDeparture",
      label: "2. Port of arrival / departure",
      fraction: 65,
    },
    {
      key: "arrivalDepartureDate",
      label: "3. Date of arrival / departure",
      date: true,
      fraction: 35,
    },
  ],
  [
    { key: "flagState", label: "4. Flag State of ship", fraction: 50 },
    { key: "lastPort", label: "5. Last port of call", fraction: 50 },
  ],
];

const crewLabel = ({ key, label }: { key: CrewKey; label: string }) =>
  crewLabels[key] || label.replace(/^\d+\.\s*/, "");
const memberName = (index: number, language: Language) =>
  `${language === "tr" ? "Mürettebat" : "Crew member"} ${index + 1}`;

/** Every cell in reading order, for going through them one by one. */
export function sheetCells(
  draft: ImoCrewListDraft,
  language: Language,
): SheetCell[] {
  const voyageCell = (field: Omit<VoyageField, "fraction">): SheetCell => ({
    id: `voyage-${field.key}`,
    label: field.label,
    context: language === "tr" ? "Gemi ve sefer" : "Vessel and voyage",
    value: draft.voyage[field.key],
    date: Boolean(field.date),
    key: field.key,
  });
  return [
    ...voyageBands.flat().map(voyageCell),
    ...draft.crew.flatMap((row, index) =>
      crewColumns.map((column) => ({
        id: `crew-${row.id}-${column.key}`,
        label: crewLabel(column),
        context: memberName(index, language),
        value: row[column.key],
        date: crewDates.includes(column.key),
        gender: column.key === "gender",
        key: column.key,
        rowId: row.id,
      })),
    ),
    voyageCell({ key: "masterName", label: "Name of signatory" }),
    voyageCell({ key: "declarationDate", label: "Date", date: true }),
  ];
}

/** The same change for a cell of the voyage or of the crew table. */
export function changeCell(
  draft: ImoCrewListDraft,
  { key, rowId }: Pick<SheetCell, "key" | "rowId">,
  value: string,
): ImoCrewListDraft {
  return rowId
    ? {
        ...draft,
        crew: draft.crew.map((row) =>
          row.id === rowId ? { ...row, [key]: value } : row,
        ),
      }
    : { ...draft, voyage: { ...draft.voyage, [key]: value } };
}

/** What can be done with one person of the list. */
export function rowActions(
  { index, total, newer }: { index: number; total: number; newer: boolean },
  language: Language,
): { action: RowAction; label: string; icon: LucideIcon }[] {
  const tr = language === "tr";
  return [
    ...(newer
      ? [
          {
            action: "update" as const,
            label: tr ? "Profilindeki bilgileri al" : "Update from profile",
            icon: RefreshCw,
          },
        ]
      : []),
    ...(index > 0
      ? [
          {
            action: "up" as const,
            label: tr ? "Yukarı taşı" : "Move up",
            icon: ArrowUp,
          },
        ]
      : []),
    ...(index < total - 1
      ? [
          {
            action: "down" as const,
            label: tr ? "Aşağı taşı" : "Move down",
            icon: ArrowDown,
          },
        ]
      : []),
    {
      action: "remove" as const,
      label: tr ? "Listeden çıkar" : "Remove from the list",
      icon: Trash2,
    },
  ];
}

export function ImoCrewSheet({
  formRef,
  draft,
  language,
  scale,
  height,
  compact,
  openRow,
  hasNewerDetails,
  onChange,
  onOpenRow,
  onRowAction,
  onOpenCell,
}: {
  formRef: RefObject<HTMLFormElement | null>;
  draft: ImoCrewListDraft;
  language: Language;
  scale: number;
  /** Of the whole sheet before it is made smaller. */
  height: number;
  /** On small screens a tapped cell opens in a window of its own. */
  compact: boolean;
  openRow: string | null;
  hasNewerDetails: (row: ImoCrewRow) => boolean;
  onChange: (update: (draft: ImoCrewListDraft) => ImoCrewListDraft) => void;
  onOpenRow: (rowId: string | null) => void;
  onRowAction: (action: RowAction, rowId: string) => void;
  onOpenCell: (cellId: string) => void;
}) {
  const tr = language === "tr";
  const invalidDate = tr
    ? "GG/AA/YYYY biçiminde geçerli bir tarih girin."
    : "Enter a valid date in DD/MM/YYYY format.";

  function openTappedCell(event: MouseEvent) {
    if (!compact || event.button !== 0) return;
    const cell = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-cell-id]",
    );
    if (!cell) return;
    event.preventDefault();
    onOpenCell(cell.dataset.cellId || "");
  }

  function openFocusedCell(event: FocusEvent) {
    if (
      !compact ||
      !(
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      )
    ) {
      return;
    }
    const cell = event.target.closest<HTMLElement>("[data-cell-id]");
    if (cell) onOpenCell(cell.dataset.cellId || "");
  }

  const voyageField = (field: Omit<VoyageField, "fraction">) => (
    <DocumentField
      key={field.key}
      id={`voyage-${field.key}`}
      label={field.label}
      value={draft.voyage[field.key]}
      date={field.date}
      invalidDate={invalidDate}
      onChange={(value) =>
        onChange((current) => changeCell(current, { key: field.key }, value))
      }
    />
  );

  return (
    <div
      className={styles.documentViewport}
      style={
        {
          "--document-scale": scale,
          "--document-height": `${height}px`,
          "--document-control-scale": 1 / scale,
        } as CSSProperties
      }
      role="region"
      aria-label={
        tr
          ? "Doldurulabilir mürettebat listesi belgesi"
          : "Editable crew list document"
      }
      tabIndex={0}
    >
      <form
        ref={formRef}
        className={styles.paper}
        lang="en"
        aria-label="IMO Crew List"
        onSubmit={(event) => event.preventDefault()}
        onClickCapture={openTappedCell}
        onFocusCapture={openFocusedCell}
      >
        <div className={styles.paperHeading}>
          <h2>CREW LIST</h2>
          <span>IMO FAL Form 5</span>
        </div>
        <fieldset className={styles.movement}>
          <legend className={styles.srOnly}>Arrival or departure</legend>
          {(["arrival", "departure"] as const).map((movement) => (
            <label key={movement}>
              <input
                type="radio"
                name="movement"
                value={movement}
                checked={draft.voyage.movement === movement}
                onChange={() =>
                  onChange((current) => ({
                    ...current,
                    voyage: { ...current.voyage, movement },
                  }))
                }
              />
              <span>{movement === "arrival" ? "Arrival" : "Departure"}</span>
            </label>
          ))}
        </fieldset>
        <div className={styles.voyageGrid}>
          {voyageBands.map((band, index) => (
            <div
              key={index}
              className={styles.voyageBand}
              style={{
                gridTemplateColumns: band
                  .map((field) => `${field.fraction}fr`)
                  .join(" "),
              }}
            >
              {band.map(voyageField)}
            </div>
          ))}
        </div>
        <table className={styles.crewTable}>
          <caption className={styles.srOnly}>Crew details</caption>
          <colgroup>
            {IMO_CREW_LIST_COLUMNS.map((column) => (
              <col
                key={column.key}
                style={{
                  width: `${(column.width / IMO_CREW_LIST_CONTENT_WIDTH) * 100}%`,
                }}
              />
            ))}
          </colgroup>
          <thead>
            <tr>
              {IMO_CREW_LIST_COLUMNS.slice(
                0,
                IMO_CREW_LIST_DOCUMENT_COLUMN_INDEX,
              ).map((column) => (
                <th key={column.key} scope="col" rowSpan={2}>
                  {column.label}
                </th>
              ))}
              <th scope="colgroup" colSpan={3}>
                {IMO_CREW_LIST_DOCUMENT_GROUP_LABEL}
              </th>
            </tr>
            <tr>
              {IMO_CREW_LIST_COLUMNS.slice(
                IMO_CREW_LIST_DOCUMENT_COLUMN_INDEX,
              ).map((column) => (
                <th key={column.key} scope="col">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.crew.map((row, index) => (
              <tr key={row.id} aria-label={memberName(index, language)}>
                <td className={styles.sequence}>
                  <div
                    className={styles.rowTools}
                    onBlur={(event) => {
                      if (
                        !compact &&
                        !event.currentTarget.contains(event.relatedTarget)
                      ) {
                        onOpenRow(null);
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key !== "Escape") return;
                      onOpenRow(null);
                      event.currentTarget.querySelector("button")?.focus();
                    }}
                  >
                    <button
                      type="button"
                      className={styles.rowTrigger}
                      aria-label={
                        tr
                          ? `${memberName(index, language)} işlemleri`
                          : `${memberName(index, language)} actions`
                      }
                      aria-expanded={openRow === row.id}
                      onClick={() =>
                        onOpenRow(openRow === row.id ? null : row.id)
                      }
                    >
                      <span className={styles.rowIndex}>{index + 1}</span>
                      <span aria-hidden="true">···</span>
                    </button>
                    {openRow === row.id && !compact ? (
                      <div className={styles.rowActions}>
                        {rowActions(
                          {
                            index,
                            total: draft.crew.length,
                            newer: hasNewerDetails(row),
                          },
                          language,
                        ).map(({ action, label, icon: Icon }) => (
                          <button
                            key={action}
                            type="button"
                            data-action={action}
                            onClick={() => onRowAction(action, row.id)}
                          >
                            <Icon size={16} aria-hidden />
                            {label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </td>
                {crewColumns.map((column) => (
                  <td
                    key={column.key}
                    data-cell-id={`crew-${row.id}-${column.key}`}
                  >
                    <DocumentField
                      id={`crew-${row.id}-${column.key}`}
                      label={crewLabel(column)}
                      hiddenLabel
                      value={row[column.key]}
                      date={crewDates.includes(column.key)}
                      gender={column.key === "gender"}
                      compact={compact}
                      invalidDate={invalidDate}
                      onChange={(value) =>
                        onChange((current) =>
                          changeCell(
                            current,
                            { key: column.key, rowId: row.id },
                            value,
                          ),
                        )
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
            {Array.from(
              { length: Math.max(0, 6 - draft.crew.length) },
              (_, index) => (
                <tr
                  key={`blank-${index}`}
                  className={styles.blankRow}
                  aria-hidden="true"
                >
                  {IMO_CREW_LIST_COLUMNS.map((column) => (
                    <td key={column.key}>&nbsp;</td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
        <div className={styles.declaration}>
          <p>{IMO_CREW_LIST_SIGNATURE_LABEL}</p>
          <div className={styles.signatureFields}>
            {voyageField({ key: "masterName", label: "Name of signatory" })}
            {voyageField({ key: "declarationDate", label: "Date", date: true })}
            <div className={styles.signature}>
              <span>Signature</span>
              <div />
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

function DocumentField({
  id,
  label,
  value,
  onChange,
  date = false,
  gender = false,
  compact = false,
  hiddenLabel = false,
  invalidDate,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  date?: boolean;
  gender?: boolean;
  compact?: boolean;
  hiddenLabel?: boolean;
  invalidDate: string;
}) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const input = textRef.current;
    if (!input) return;
    const resize = () => {
      input.style.height = "auto";
      input.style.height = `${input.scrollHeight + 2}px`;
    };
    resize();
    let width = input.clientWidth;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (width === input.clientWidth) return;
      width = input.clientWidth;
      // Resizing an observed textarea during delivery can loop in WebKit.
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          resize();
        });
      }
    });
    observer.observe(input);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  const labelClass = hiddenLabel ? styles.srOnly : styles.fieldLabel;
  if (date) {
    return (
      <div className={styles.field} data-cell-id={id}>
        <DateTextField
          label={label}
          value={value}
          onChange={onChange}
          placeholder=""
          invalidText={invalidDate}
          autoComplete="off"
          className={styles.field}
          labelClassName={labelClass}
          inputClassName={styles.dateInput}
        />
      </div>
    );
  }
  if (gender) {
    return (
      <div className={styles.field} data-cell-id={id}>
        <label htmlFor={id} className={labelClass}>
          {label}
        </label>
        {compact ? (
          <button
            id={id}
            type="button"
            className={styles.selectInput}
            aria-label={`${label}${value ? `: ${value}` : ""}`}
            aria-haspopup="dialog"
          >
            {normalizeImoGender(value) || "—"}
          </button>
        ) : (
          <select
            id={id}
            value={normalizeImoGender(value)}
            className={styles.selectInput}
            onChange={(event) =>
              onChange(normalizeImoGender(event.target.value))
            }
          >
            <option value="">—</option>
            <option value="M">M</option>
            <option value="F">F</option>
          </select>
        )}
      </div>
    );
  }
  return (
    <div className={styles.field} data-cell-id={id}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <textarea
        ref={textRef}
        id={id}
        value={value}
        rows={1}
        onChange={(event) => {
          const input = event.currentTarget;
          const { selectionStart, selectionEnd } = input;
          const next = cleanImoField(input.value);
          onChange(next);
          if (next !== input.value) {
            requestAnimationFrame(() =>
              input.setSelectionRange(selectionStart, selectionEnd),
            );
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        maxLength={IMO_CREW_LIST_MAX_FIELD_LENGTH}
        autoCapitalize="sentences"
        autoComplete="off"
        spellCheck={false}
        className={styles.textInput}
      />
    </div>
  );
}
