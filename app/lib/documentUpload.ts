"use client";

import { preparePhotoUpload } from "./photoUpload";
import {
  createSafeStoragePath,
  maximumCrewDocumentUploadBytes,
  maximumYachtDocumentUploadBytes,
  safeDocumentUploadMimeTypes,
  safeImageUploadMimeTypes,
  validateStorageUpload,
} from "./storage";
import { useStoredFiles } from "./storedFiles";

/** Where documents are kept and which files may be stored there. */
export const documentStores = {
  yacht: {
    bucket: "documents",
    types: safeDocumentUploadMimeTypes,
    maximumBytes: maximumYachtDocumentUploadBytes,
    accept:
      ".pdf,.jpg,.jpeg,.png,.webp,.avif,.heic,.heif,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt",
  },
  crew: {
    bucket: "crew-documents",
    types: new Set([...safeImageUploadMimeTypes, "application/pdf"]),
    maximumBytes: maximumCrewDocumentUploadBytes,
    accept: ".pdf,.jpg,.jpeg,.png,.webp,.avif,.heic,.heif",
  },
} as const;

export type DocumentStore = keyof typeof documentStores;

/** Gets a chosen file ready to be stored; null when it cannot be used. */
export async function prepareDocumentFile(store: DocumentStore, chosen: File) {
  const { types, maximumBytes } = documentStores[store];
  const file = await preparePhotoUpload(chosen).catch(() => null);
  return file && !validateStorageUpload(file, types, maximumBytes)
    ? file
    : null;
}

/** Saves a document together with its new file, if there is one. */
export function useDocumentFile(store: DocumentStore, ownerId: string) {
  const files = useStoredFiles(documentStores[store].bucket);
  return async function save<T>(
    file: File | null,
    request: (path: string) => Promise<T>,
  ) {
    const path = file
      ? await files.store(
          file,
          createSafeStoragePath(ownerId, file, "document"),
        )
      : "";
    return files.send([path], () => request(path));
  };
}
