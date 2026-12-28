import type { Language } from "./languages";

/** A paper of the yacht, for its captain and, when shared, for the crew. */
export type YachtDocument = {
  id: string;
  title: string;
  category: string;
  fileName: string;
  /** A calendar day, YYYY-MM-DD. */
  expiryDate: string | null;
  shared: boolean;
  createdAt: string;
  /** A temporary link to the file; empty when the file is missing. */
  url: string;
};

export const maximumDocumentTitleLength = 120;

export const yachtDocumentCategories = [
  "Yacht Papers",
  "License",
  "Insurance",
  "Technical",
  "Manual",
  "Contract",
  "Invoice",
  "Crew",
  "Other",
] as const;

const categories: Record<string, Record<Language, string>> = {
  "Yacht Papers": { en: "Yacht papers", tr: "Yat evrakı" },
  License: { en: "Licences and certificates", tr: "Ruhsat ve sertifika" },
  Insurance: { en: "Insurance", tr: "Sigorta" },
  Technical: { en: "Technical", tr: "Teknik" },
  Manual: { en: "Manuals", tr: "Kullanım kılavuzu" },
  Contract: { en: "Contracts", tr: "Sözleşme" },
  Invoice: { en: "Invoices", tr: "Fatura" },
  Crew: { en: "Crew", tr: "Mürettebat" },
  Other: { en: "Other", tr: "Diğer" },
};

/** Early records may hold a category that no longer exists. */
export function knownDocumentCategory(category: string) {
  return category in categories ? category : "Other";
}

export function documentCategoryLabel(category: string, language: Language) {
  return categories[knownDocumentCategory(category)][language];
}
