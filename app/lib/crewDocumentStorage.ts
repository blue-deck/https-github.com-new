import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  parsePrivateStorageReference,
  type PrivateStorageReference,
} from "./privateStorageUrls";
import { resolvePrivateStorageUrls } from "./signedLinksServer";
import { resolveSupabaseUrl } from "./supabaseConfig";

const crewDocumentsBucket = "crew-documents";

/**
 * Where the file of a certificate is kept: "" without a file, null when the
 * reference does not belong to this crew member.
 */
export function crewDocumentPath(
  value: unknown,
  profileId: string,
  supabaseUrl: string,
) {
  if (value === null || value === undefined || value === "") return "";
  return (
    parsePrivateStorageReference(fileReference(value, profileId), supabaseUrl)
      ?.path ?? null
  );
}

/** True when the path is an uploaded file of this crew member. */
export async function crewDocumentFileExists(
  service: SupabaseClient,
  profileId: string,
  path: unknown,
) {
  const supabaseUrl = resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const own = crewDocumentPath(path, profileId, supabaseUrl);
  if (!own || own !== path) return false;
  const { data, error } = await service.storage
    .from(crewDocumentsBucket)
    .createSignedUrl(own, 60);
  return !error && Boolean(data?.signedUrl);
}

/**
 * Adds a temporary link to each certificate's file. `has_file` stays true when
 * the link could not be made, so that a missing file is not a surprise.
 */
export async function signCrewDocuments<
  T extends Record<string, unknown> & { file_url?: unknown },
>(
  client: SupabaseClient,
  rows: readonly T[],
  profileId: string,
  supabaseUrl: string,
) {
  const urls = await resolvePrivateStorageUrls(
    client,
    rows.map((row) => fileReference(row.file_url, profileId)),
    supabaseUrl,
  );
  return rows.map((row, index) => ({
    ...row,
    file_url: urls[index] || "",
    has_file: Boolean(crewDocumentPath(row.file_url, profileId, supabaseUrl)),
  }));
}

function fileReference(
  value: unknown,
  profileId: string,
): PrivateStorageReference {
  return {
    value,
    defaultBucket: crewDocumentsBucket,
    allowedBuckets: [crewDocumentsBucket],
    expectedPathOwner: profileId,
  };
}
