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
  file: { path: string; name: string } | null;
};

/** Checks what the captain entered for a document. */
export function readYachtDocument(
  value: Record<string, unknown>,
): YachtDocumentInput | { problem: string; code: string } {
  const title = text(value.title);
  if (!title || title.length > maximumDocumentTitleLength) {
    return { problem: "Give the document a name.", code: "invalid_title" };
  }
  const category = yachtDocumentCategories.find(
    (item) => item === value.category,
  );
  if (!category) {
    return { problem: "Choose a category.", code: "invalid_category" };
  }
  const expiryDate = value.expiryDate === null ? null : value.expiryDate;
  if (expiryDate !== null && !isCalendarDay(expiryDate)) {
    return { problem: "Choose a valid date.", code: "invalid_date" };
  }

  const path = text(value.path);
  return {
    title,
    category,
    expiryDate,
    shared: value.shared === true,
    file: path
      ? { path, name: text(value.fileName).slice(0, 255) || "document" }
      : null,
  };
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
