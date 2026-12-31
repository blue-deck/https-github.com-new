import { isCanonicalUuid } from "./activeBearerClaims";
import { isCalendarDay } from "./checklists";

/**
 * What one field of a record may hold: `read` turns what was sent into what is
 * stored, and answers undefined for anything it does not know.
 */
export type RecordField = {
  read: (value: unknown) => unknown;
  /** Without it a new record means nothing. */
  needed?: boolean;
  /** Where it is kept, when that is called something else. */
  column?: string;
};
export type RecordFields = Readonly<Record<string, RecordField>>;

const nothing = (value: unknown) =>
  value === null || value === undefined || value === "";

export const words = (longest: number): RecordField => ({
  read: (value) => {
    const text = typeof value === "string" ? value.trim() : undefined;
    return text !== undefined && text.length <= longest ? text : undefined;
  },
});

export const oneOf = (choices: readonly string[]): RecordField => ({
  read: (value) => choices.find((choice) => choice === value),
});

/** A calendar day, YYYY-MM-DD, or none. */
export const day: RecordField = {
  read: (value) =>
    nothing(value) ? null : isCalendarDay(value) ? value : undefined,
};

/** A time of the clock on board, HH:MM, or none. */
export const time: RecordField = {
  read: (value) =>
    nothing(value)
      ? null
      : typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
        ? value
        : undefined,
};

/** A number from nothing to `most`, or none. */
export const amount = (most: number, decimals = 0): RecordField => ({
  read: (value) => {
    if (nothing(value)) return null;
    if (typeof value !== "number" || !(value >= 0 && value <= most)) {
      return undefined;
    }
    return Number(value.toFixed(decimals));
  },
});

/** Another record or person, or none. */
export const link: RecordField = {
  read: (value) =>
    nothing(value)
      ? null
      : typeof value === "string" && isCanonicalUuid(value)
        ? value
        : undefined,
};

export const links = (most: number): RecordField => ({
  read: (value) =>
    Array.isArray(value) &&
    value.length <= most &&
    value.every((id) => typeof id === "string" && isCanonicalUuid(id))
      ? [...new Set(value)]
      : undefined,
});

/** Whoever does it, by the crew profile. */
export const person: RecordField = { ...link, column: "assigned_to" };

export const needed = (field: RecordField): RecordField => ({
  needed: true,
  read: (value) => field.read(value) || undefined,
});

/**
 * The columns of what was sent, or the name of the field that is wrong. Of a
 * change only what is there is read: the rest may have been changed on
 * another device in the meantime.
 */
export function readRecord(
  fields: RecordFields,
  value: Record<string, unknown>,
  isNew: boolean,
): { record: Record<string, unknown> } | { wrong: string } {
  const record: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(fields)) {
    if (!(name in value)) {
      if (isNew && field.needed) return { wrong: name };
      continue;
    }
    const stored = field.read(value[name]);
    if (stored === undefined) return { wrong: name };
    record[field.column || columnOf(name)] = stored;
  }
  return { record };
}

/** serialNumber is kept as serial_number. */
function columnOf(name: string) {
  return name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}
