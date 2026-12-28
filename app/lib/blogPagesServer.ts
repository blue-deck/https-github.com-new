import "server-only";

import {
  articleIn,
  articleSummary,
  type Article,
  type ArticleSummary,
  type BlogPost,
} from "./blog";
import { getPublishedBlogPost, getPublishedBlogPosts } from "./blogServer";
import type { Language } from "./languages";

// Every page gets its articles in both languages, so that it changes between
// them at once.
type InBothLanguages<Content> = Record<Language, Content>;

export type BlogArticle = {
  article: InBothLanguages<Article>;
  others: InBothLanguages<ArticleSummary[]>;
  updatedAt: string | null;
};

const otherArticles = 2;

/** The articles for a list, the newest first. */
export async function blogArticles(maximum?: number) {
  return summaries((await getPublishedBlogPosts()).slice(0, maximum));
}

/** An article and what to read next; null when there is none by that name. */
export async function blogArticle(slug: string): Promise<BlogArticle | null> {
  const [post, posts] = await Promise.all([
    getPublishedBlogPost(slug),
    getPublishedBlogPosts(),
  ]);
  if (!post) return null;
  const others = posts.filter(({ id }) => id !== post.id);
  return {
    article: { en: published(post, "en"), tr: published(post, "tr") },
    others: summaries(others.slice(0, otherArticles)),
    updatedAt: post.publishedUpdatedAt,
  };
}

/** Where the articles are and when they changed, for search engines. */
export async function blogAddresses() {
  return (await getPublishedBlogPosts()).map((post) => ({
    slug: published(post, "en").slug,
    changedAt: post.publishedUpdatedAt ?? post.publishedAt ?? undefined,
  }));
}

function summaries(posts: BlogPost[]): InBothLanguages<ArticleSummary[]> {
  const inLanguage = (language: Language) =>
    posts.map((post) => articleSummary(published(post, language)));
  return { en: inLanguage("en"), tr: inLanguage("tr") };
}

/** Only what has been published; the working copy stays with the editors. */
function published(post: BlogPost, language: Language) {
  if (!post.published || !post.publishedAt) {
    throw new Error("A published article has no published text.");
  }
  return articleIn(post.published, language, post.publishedAt);
}
