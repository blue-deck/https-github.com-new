import "server-only";

import {
  articleIn,
  articleSummary,
  type Article,
  type ArticleSummary,
} from "./blog";
import {
  getPublishedBlogPost,
  getPublishedBlogPosts,
  type PublishedArticle,
} from "./blogServer";
import type { Language } from "./languages";

// Every page gets its articles in both languages, so that it changes between
// them at once.
type InBothLanguages<Content> = Record<Language, Content>;

export type BlogArticle = {
  article: InBothLanguages<Article>;
  others: InBothLanguages<ArticleSummary[]>;
  updatedAt: string;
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
    article: { en: read(post, "en"), tr: read(post, "tr") },
    others: summaries(others.slice(0, otherArticles)),
    updatedAt: post.updatedAt,
  };
}

/** Where the articles are and when they changed, for search engines. */
export async function blogAddresses() {
  return (await getPublishedBlogPosts()).map(({ document, updatedAt }) => ({
    slug: document.slug,
    changedAt: updatedAt,
  }));
}

function summaries(
  posts: PublishedArticle[],
): InBothLanguages<ArticleSummary[]> {
  const inLanguage = (language: Language) =>
    posts.map((post) => articleSummary(read(post, language)));
  return { en: inLanguage("en"), tr: inLanguage("tr") };
}

function read(post: PublishedArticle, language: Language) {
  return articleIn(post.document, language, post.publishedAt);
}
