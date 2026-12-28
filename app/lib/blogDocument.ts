import {
  blogCategories,
  emptyBlogText,
  type BlogDocument,
  type BlogSection,
  type BlogText,
} from "./blog";
import { languages, type Language } from "./languages";
import { resolveSupabaseUrl } from "./supabaseConfig";

// What an article is made of. The form keeps to it, and the server checks
// everything again.

const shortTexts = {
  title: 180,
  description: 500,
  imageAlt: 300,
  takeaway: 1_500,
  ctaTitle: 180,
  ctaDescription: 700,
  ctaLabel: 80,
  ctaHref: 500,
  seoTitle: 100,
  seoDescription: 300,
} as const;

/** How long each part can be. */
export const blogLimits = {
  ...shortTexts,
  slug: 100,
  sections: 40,
  sectionTitle: 180,
  /** All paragraphs of a section together, and all its points. */
  sectionText: 20_000,
  sectionPoints: 10_000,
  checklist: 10_000,
} as const;

/** The database keeps 256 KB; it writes a little wider than JSON.stringify. */
export const blogDocumentBytes = 240 * 1024;

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isBlogSlug(slug: string) {
  return slug.length <= blogLimits.slug && slugPattern.test(slug);
}

/** A title as it stands in the address of an article. */
export function blogSlug(title: string) {
  return title
    .toLowerCase()
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, blogLimits.slug)
    .replace(/-+$/, "");
}

const uploadedCovers = `${resolveSupabaseUrl(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
)}/storage/v1/object/public/blog-media/`;

export const uploadedCoverLink = (file: string) => `${uploadedCovers}${file}`;

/** The stored file of an uploaded cover, or "" for one that has none. */
export function uploadedCoverFile(link: string) {
  const file = link.startsWith(uploadedCovers)
    ? link.slice(uploadedCovers.length)
    : "";
  return /^[a-f0-9-]{36}\.webp$/.test(file) ? file : "";
}

/** Only pictures of BlueDeck: an uploaded one, or one that came with the site. */
function isBlogCover(link: string) {
  return (
    /^\/media\/guides\/[a-z0-9-]+\.webp$/.test(link) ||
    uploadedCoverFile(link) !== ""
  );
}

/** A button leads to a page of BlueDeck, never to another website. */
function isOwnPage(link: string) {
  return (
    /^\/(?!\/)[a-zA-Z0-9/_?&=.#%-]*$/.test(link) &&
    !/%(?:0a|0d|2f|5c)/i.test(link)
  );
}

/** An article in its proper form, or null for what cannot be one. */
export function readBlogDocument(input: unknown): BlogDocument | null {
  if (!isRecord(input) || !isRecord(input.content)) return null;
  const { slug } = input;
  const categoryId = blogCategories.find((id) => id === input.categoryId);
  const coverImage = readText(input.coverImage, 500);
  const author = readText(input.author, 100);
  if (
    typeof slug !== "string" ||
    !isBlogSlug(slug) ||
    !categoryId ||
    coverImage === null ||
    (coverImage && !isBlogCover(coverImage)) ||
    author === null
  ) {
    return null;
  }

  const content: BlogDocument["content"] = {};
  for (const { code } of languages) {
    if (!input.content[code]) continue;
    const text = readBlogText(input.content[code]);
    if (!text) return null;
    content[code] = text;
  }
  return Object.keys(content).length
    ? { slug, categoryId, coverImage, author, content }
    : null;
}

function readBlogText(input: unknown): BlogText | null {
  if (!isRecord(input)) return null;
  const text = emptyBlogText();
  for (const key of Object.keys(shortTexts) as (keyof typeof shortTexts)[]) {
    const value = readText(input[key], shortTexts[key]);
    if (value === null) return null;
    text[key] = value;
  }
  if (text.ctaHref && !isOwnPage(text.ctaHref)) return null;

  const checklist = readTexts(input.checklist, blogLimits.checklist);
  if (!checklist || !Array.isArray(input.sections)) return null;
  if (input.sections.length > blogLimits.sections) return null;
  const sections: BlogSection[] = [];
  for (const part of input.sections) {
    const section = readSection(part);
    if (!section || sections.some(({ id }) => id === section.id)) return null;
    sections.push(section);
  }
  return { ...text, checklist, sections };
}

function readSection(input: unknown): BlogSection | null {
  if (!isRecord(input)) return null;
  const { id } = input;
  const title = readText(input.title, blogLimits.sectionTitle);
  const paragraphs = readTexts(input.paragraphs, blogLimits.sectionText);
  const bullets = readTexts(input.bullets ?? [], blogLimits.sectionPoints);
  return typeof id === "string" &&
    isBlogSlug(id) &&
    title !== null &&
    paragraphs &&
    bullets
    ? { id, title, paragraphs, bullets }
    : null;
}

function readTexts(input: unknown, maximum: number) {
  if (!Array.isArray(input)) return null;
  const texts = input.map((part) => readText(part, maximum));
  const read = texts.filter((text) => text !== null);
  return read.length === texts.length && read.join("").length <= maximum
    ? read.filter(Boolean)
    : null;
}

function readText(input: unknown, maximum: number) {
  return typeof input === "string" &&
    input.length <= maximum &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(input)
    ? input.trim()
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Something an article still needs before readers can see it. */
export type MissingPart = {
  part: "cover" | "title" | "description" | "sections" | "section" | "button";
  /** In which language; the cover belongs to both. */
  language?: Language;
  /** Which section, counted from 1. */
  number?: number;
};

export function missingParts({ coverImage, content }: BlogDocument) {
  const missing: MissingPart[] = coverImage ? [] : [{ part: "cover" }];
  for (const { code: language } of languages) {
    const text = content[language];
    if (!text) continue;
    if (!text.title) missing.push({ part: "title", language });
    if (!text.description) missing.push({ part: "description", language });
    if (!text.sections.length) missing.push({ part: "sections", language });
    text.sections.forEach(({ title, paragraphs, bullets }, index) => {
      if (!title || !(paragraphs.length || bullets.length)) {
        missing.push({ part: "section", language, number: index + 1 });
      }
    });
    const button = [text.ctaTitle, text.ctaLabel, text.ctaHref];
    if (
      [...button, text.ctaDescription].some(Boolean) &&
      !button.every(Boolean)
    ) {
      missing.push({ part: "button", language });
    }
  }
  return missing;
}
