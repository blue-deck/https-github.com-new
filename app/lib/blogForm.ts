import {
  emptyBlogText,
  type BlogCategoryId,
  type BlogDocument,
  type BlogText,
} from "./blog";
import { blogSlug } from "./blogDocument";
import { languages, type Language } from "./languages";
import { listLines, textLines } from "./textLines";

/** A section while somebody writes it: every line is a paragraph or a point. */
export type SectionForm = {
  id: string;
  title: string;
  text: string;
  points: string;
};

export type ArticleTextForm = Omit<BlogText, "sections" | "checklist"> & {
  sections: SectionForm[];
  checklist: string;
};

/** What the form of an article holds; the cover goes its own way. */
export type ArticleForm = {
  slug: string;
  categoryId: BlogCategoryId;
  content: Partial<Record<Language, ArticleTextForm>>;
};

export function newSection(): SectionForm {
  return { id: crypto.randomUUID(), title: "", text: "", points: "" };
}

export function newTextForm(text = emptyBlogText()): ArticleTextForm {
  const sections = text.sections.map(({ id, title, paragraphs, bullets }) => ({
    id,
    title,
    text: paragraphs.join("\n\n"),
    points: bullets.join("\n"),
  }));
  return {
    ...text,
    // There is always a place to go on writing.
    sections: sections.length ? sections : [newSection()],
    checklist: text.checklist.join("\n"),
  };
}

export function articleForm({
  slug,
  categoryId,
  content,
}: BlogDocument): ArticleForm {
  const form: ArticleForm = { slug, categoryId, content: {} };
  for (const { code } of languages) {
    const text = content[code];
    if (text) form.content[code] = newTextForm(text);
  }
  return form;
}

/** The article as the form has it now; what it does not know stays as it is. */
export function articleFrom(
  form: ArticleForm,
  { slug, author, coverImage }: BlogDocument,
): BlogDocument {
  const content: BlogDocument["content"] = {};
  for (const { code } of languages) {
    const text = form.content[code];
    if (text) content[code] = textFrom(text);
  }
  return {
    slug: blogSlug(form.slug) || slug,
    categoryId: form.categoryId,
    coverImage,
    author,
    content,
  };
}

function textFrom({
  sections,
  checklist,
  ...words
}: ArticleTextForm): BlogText {
  const text = emptyBlogText();
  for (const key of Object.keys(words) as (keyof typeof words)[]) {
    // Without somewhere to go there is no button.
    if (key.startsWith("cta") && !words.ctaHref) continue;
    text[key] = words[key].replace(/\s+/g, " ").trim();
  }
  return {
    ...text,
    checklist: listLines(checklist),
    sections: sections
      .map(({ id, title, text, points }) => ({
        id,
        title: title.trim(),
        paragraphs: textLines(text),
        bullets: listLines(points),
      }))
      .filter(
        ({ title, paragraphs, bullets }) =>
          title || paragraphs.length || bullets.length,
      ),
  };
}
