import { isCalendarDay } from "./checklists";
import {
  maximumDocumentTitleLength,
  yachtDocumentCategories,
} from "./yachtDocuments";

export type YachtDocumentInput = {
  title: string;
  category: string;
  expiryDate: string | null;
  shared: boolean;
  /** Only when a file was uploaded. */
  file?: { path: string; name: string };
};

type Problem = { problem: string; code: string };

/** Checks what the captain entered for a new document. */
export function readYachtDocument(
  value: Record<string, unknown>,
): YachtDocumentInput | Problem {
  const { title = "", category = "", expiryDate = "", shared = false } = value;
  return readYachtDocumentChange({
    ...value,
    title,
    category,
    expiryDate,
    shared,
  }) as YachtDocumentInput | Problem;
}

/**
 * Checks what the captain changed. Only that is sent: the rest may have been
 * changed on another device in the meantime.
 */
export function readYachtDocumentChange(
  value: Record<string, unknown>,
): Partial<YachtDocumentInput> | Problem {
  const change: Partial<YachtDocumentInput> = {};
  if ("title" in value) {
    const title = text(value.title);
    if (!title || title.length > maximumDocumentTitleLength) {
      return { problem: "Give the document a name.", code: "invalid_title" };
    }
    change.title = title;
  }
  if ("category" in value) {
    const category = yachtDocumentCategories.find(
      (item) => item === value.category,
    );
    if (!category) {
      return { problem: "Choose a category.", code: "invalid_category" };
    }
    change.category = category;
  }
  if ("expiryDate" in value) {
    const { expiryDate } = value;
    if (expiryDate !== null && !isCalendarDay(expiryDate)) {
      return { problem: "Choose a valid date.", code: "invalid_date" };
    }
    change.expiryDate = expiryDate;
  }
  if ("shared" in value) change.shared = value.shared === true;

  const path = text(value.path);
  if (path) {
    const name = text(value.fileName).slice(0, 255) || "document";
    change.file = { path, name };
  }
  return change;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
