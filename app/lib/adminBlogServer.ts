import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminArticle } from "./adminBlog";
import { readBlogDocument, uploadedCoverFile } from "./blogDocument";
import { noteFailure } from "./siteErrorsServer";

export const coverBucket = "blog-media";

export const articleColumns =
  "id,status,draft,published,published_at,updated_at,version";

export type StoredArticle = {
  id: string;
  status: string;
  draft: unknown;
  published: unknown;
  published_at: string | null;
  updated_at: string;
  version: number;
};

/** A stored article for the administrators, or null when it is unreadable. */
export function adminArticle(row: StoredArticle): AdminArticle | null {
  const document = readBlogDocument(row.draft);
  if (!document) {
    noteFailure("blog", "article_not_readable", undefined, { id: row.id });
    return null;
  }
  // Read in the same way, two equal articles are written alike.
  const seen = JSON.stringify(readBlogDocument(row.published));
  return {
    id: row.id,
    state:
      row.status !== "published"
        ? "draft"
        : seen === JSON.stringify(document)
          ? "published"
          : "changed",
    document,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

/** The covers an article shows: in its working copy and to its readers. */
export function coversOf(row: StoredArticle) {
  return [row.draft, row.published]
    .map((document) => readBlogDocument(document)?.coverImage || "")
    .filter(Boolean);
}

/** Removes uploaded covers that nothing shows any more. */
export async function forgetCovers(
  service: SupabaseClient,
  before: readonly string[],
  now: readonly string[] = [],
) {
  const files = [...new Set(before)]
    .filter((cover) => !now.includes(cover))
    .map(uploadedCoverFile)
    .filter(Boolean);
  if (!files.length) return;
  const { error } = await service.storage.from(coverBucket).remove(files);
  if (error) noteFailure("blog", "cover_not_removed", error);
}
