import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  crewPortfolioBucket,
  normalizeCrewPortfolioStoragePath,
} from "./crewPortfolioStorage";
import {
  parsePrivateStorageReference,
  type PrivateStorageReference,
  type StoredFile,
} from "./privateStorageUrls";
import { noteFailure } from "./siteErrorsServer";

// Long enough to read a page or open a document without reloading it.
const readingSeconds = 60 * 60;
const filesAtOnce = 100;

/**
 * Temporary links to files that are not public, in the same order. Without
 * its file a record has "": the page around it still opens.
 */
async function signFiles(
  client: SupabaseClient,
  files: readonly (StoredFile | null)[],
  seconds = readingSeconds,
) {
  const wanted = new Map<string, Set<string>>();
  for (const file of files) {
    if (!file) continue;
    const paths = wanted.get(file.bucket) ?? new Set();
    wanted.set(file.bucket, paths.add(file.path));
  }

  const links = new Map<string, string>();
  await Promise.all(
    [...wanted].map(async ([bucket, found]) => {
      const paths = [...found];
      for (let start = 0; start < paths.length; start += filesAtOnce) {
        try {
          const { data, error } = await client.storage
            .from(bucket)
            .createSignedUrls(paths.slice(start, start + filesAtOnce), seconds);
          if (error) throw error;
          for (const { path, signedUrl } of data) {
            if (path && signedUrl) links.set(`${bucket}/${path}`, signedUrl);
          }
        } catch (error) {
          noteFailure("files", "links_not_made", error, { bucket });
        }
      }
    }),
  );
  return files.map(
    (file) => (file && links.get(`${file.bucket}/${file.path}`)) || "",
  );
}

/** Links to what records say about their files. */
export function resolvePrivateStorageUrls(
  client: SupabaseClient,
  references: readonly PrivateStorageReference[],
  supabaseUrl: string,
) {
  return signFiles(
    client,
    references.map((reference) =>
      parsePrivateStorageReference(reference, supabaseUrl),
    ),
  );
}

/** Links to photos of these people. */
export function signCrewPortfolioReferences(
  client: SupabaseClient,
  values: readonly unknown[],
  ownerIds: readonly unknown[],
  supabaseUrl: string,
  seconds?: number,
) {
  return signFiles(
    client,
    values.map((value) => {
      const path = normalizeCrewPortfolioStoragePath(
        value,
        ownerIds,
        supabaseUrl,
      );
      return path ? { bucket: crewPortfolioBucket, path } : null;
    }),
    seconds,
  );
}

export async function signCrewPortfolioReference(
  client: SupabaseClient,
  value: unknown,
  ownerIds: readonly unknown[],
  supabaseUrl: string,
  seconds?: number,
) {
  const [link] = await signCrewPortfolioReferences(
    client,
    [value],
    ownerIds,
    supabaseUrl,
    seconds,
  );
  return link;
}
