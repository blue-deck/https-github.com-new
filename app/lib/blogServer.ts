import "server-only";

import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import type { BlogDocument } from "./blog";
import { isBlogSlug, readBlogDocument } from "./blogDocument";
import { noteFailure } from "./siteErrorsServer";
import { resolveSupabaseUrl } from "./supabaseConfig";

/** An article as its readers see it. */
export type PublishedArticle = {
  id: string;
  document: BlogDocument;
  publishedAt: string;
  updatedAt: string;
};

type Row = {
  id: string;
  published: unknown;
  published_at: string;
  published_updated_at: string;
};

const columns = "id,published,published_at,published_updated_at";

/** Only what is published; the working copies are for the administrators. */
function publishedArticles() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Blog storage is unavailable.");
  const url = resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  })
    .from("blog_posts")
    .select(columns)
    .eq("status", "published")
    .abortSignal(AbortSignal.timeout(8_000))
    .retry(false);
}

// Within one page the same question is asked once; nothing is kept longer.

/** All articles, the newest first. */
export const getPublishedBlogPosts = cache(async () => {
  const { data, error } = await publishedArticles()
    .order("published_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1000);
  if (error) {
    throw new Error("Blog articles could not be loaded.", { cause: error });
  }
  return (data as Row[]).map(fromRow).filter((article) => article !== null);
});

export const getPublishedBlogPost = cache(async (slug: string) => {
  if (!isBlogSlug(slug)) return null;
  const { data, error } = await publishedArticles()
    .eq("slug", slug)
    .maybeSingle();
  if (error) {
    throw new Error("The blog article could not be loaded.", { cause: error });
  }
  return data ? fromRow(data as Row) : null;
});

/** One article that cannot be read does not take the others with it. */
function fromRow(row: Row): PublishedArticle | null {
  const document = readBlogDocument(row.published);
  if (!document) {
    noteFailure("blog", "article_not_readable", undefined, { id: row.id });
    return null;
  }
  return {
    id: row.id,
    document,
    publishedAt: row.published_at,
    updatedAt: row.published_updated_at,
  };
}
