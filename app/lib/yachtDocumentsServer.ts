import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  parsePrivateStorageReference,
  type PrivateStorageReference,
} from "./privateStorageUrls";
import { resolvePrivateStorageUrls } from "./signedLinksServer";
import { resolveSupabaseUrl } from "./supabaseConfig";
import type { YachtDocumentInput } from "./yachtDocumentRequest";
import type { YachtDocument } from "./yachtDocuments";

const documentColumns =
  "id,title,category,file_url,file_name,expiry_date,visibility,created_at";

/** The caller has checked that the member may see these documents. */
export async function loadYachtDocuments(
  service: SupabaseClient,
  yachtId: string,
  { sharedOnly = false, documentId = "" } = {},
): Promise<YachtDocument[]> {
  let query = service
    .from("yacht_documents")
    .select(documentColumns)
    .eq("yacht_id", yachtId);
  if (sharedOnly) query = query.eq("visibility", "crew");
  if (documentId) query = query.eq("id", documentId);
  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throw error;

  const rows = data || [];
  const urls = await resolvePrivateStorageUrls(
    service,
    rows.map((row) => fileReference(row.file_url, yachtId)),
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  );
  return rows.map((row, index) => ({
    id: row.id as string,
    title: text(row.title) || text(row.file_name),
    category: text(row.category),
    fileName: text(row.file_name),
    expiryDate: text(row.expiry_date) || null,
    shared: row.visibility === "crew",
    createdAt: text(row.created_at),
    url: urls[index] || "",
  }));
}

/** What the captain entered as it is stored; only what was sent. */
export function yachtDocumentRow({
  title,
  category,
  expiryDate,
  shared,
  file,
}: Partial<YachtDocumentInput>) {
  return {
    ...(title === undefined ? {} : { title }),
    ...(category === undefined ? {} : { category }),
    ...(expiryDate === undefined ? {} : { expiry_date: expiryDate }),
    ...(shared === undefined
      ? {}
      : { visibility: shared ? "crew" : "captain" }),
    ...(file ? { file_url: file.path, file_name: file.name } : {}),
  };
}

/** True when this yacht's own, uploaded file is behind the path. */
export async function yachtFileExists(
  service: SupabaseClient,
  yachtId: string,
  path: string,
) {
  const reference = fileReference(path, yachtId);
  const file = parsePrivateStorageReference(
    reference,
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  );
  if (!file || file.path !== path) return false;
  const { data, error } = await service.storage
    .from(file.bucket)
    .createSignedUrl(file.path, 60);
  return !error && Boolean(data?.signedUrl);
}

function fileReference(
  value: unknown,
  yachtId: string,
): PrivateStorageReference {
  return {
    value,
    defaultBucket: "documents",
    allowedBuckets: ["documents", "yacht-documents"],
    expectedPathOwner: yachtId,
  };
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
