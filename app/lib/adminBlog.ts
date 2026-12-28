import type { BlogCategoryId, BlogDocument } from "./blog";
import type { Language } from "./languages";

/** "changed": readers still see it as it was before the latest changes. */
export type ArticleState = "draft" | "published" | "changed";

/** An article as the administrators work on it. */
export type AdminArticle = {
  id: string;
  state: ArticleState;
  /** The working copy; readers see what was published last. */
  document: BlogDocument;
  /** When it came online for the first time. Its address stays from then on. */
  publishedAt: string | null;
  updatedAt: string;
  /** Grows with every change, so nobody overwrites what they have not seen. */
  version: number;
};

/** An article as it stands in the list of all. */
export type AdminArticleRow = {
  id: string;
  state: ArticleState;
  titles: Partial<Record<Language, string>>;
  categoryId: BlogCategoryId;
  updatedAt: string;
};

export const adminBlogAddress = "/api/admin/blog";

export const adminArticleAddress = (id: string) =>
  `${adminBlogAddress}/${encodeURIComponent(id)}`;

/** A cover fills the width of the page. */
export const coverMinimum = { width: 800, height: 450 };

const states = {
  draft: { tone: "warning", en: "Draft", tr: "Taslak" },
  published: { tone: "success", en: "Online", tr: "Yayında" },
  changed: {
    tone: "info",
    en: "Changes not published",
    tr: "Değişiklik bekliyor",
  },
} as const;

export function articleStateLabel(state: ArticleState, language: Language) {
  return { tone: states[state].tone, text: states[state][language] };
}
