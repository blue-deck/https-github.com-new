import type { Language } from "./languages";

export const blogCategories = [
  "yacht-management",
  "onboard-life",
  "cv-profile",
] as const;

export type BlogCategoryId = (typeof blogCategories)[number];

export const blogCategoryNames: Record<
  Language,
  Record<BlogCategoryId, string>
> = {
  en: {
    "yacht-management": "Running a yacht",
    "onboard-life": "Life on board",
    "cv-profile": "CV and profile",
  },
  tr: {
    "yacht-management": "Yat yönetimi",
    "onboard-life": "Teknede yaşam",
    "cv-profile": "CV ve profil",
  },
};

export type BlogSection = {
  id: string;
  title: string;
  paragraphs: string[];
  bullets: string[];
};

/** The words of an article in one language. */
export type BlogText = {
  title: string;
  description: string;
  /** What the cover shows, for somebody who cannot see it. */
  imageAlt: string;
  /** The one thought to take along; it stands out above the text. */
  takeaway: string;
  sections: BlogSection[];
  checklist: string[];
  /** The button below the article, and what is said beside it. */
  ctaTitle: string;
  ctaDescription: string;
  ctaLabel: string;
  ctaHref: string;
  /** What search engines show instead of title and description. */
  seoTitle: string;
  seoDescription: string;
};

/** An article as it is stored: in one language or in both. */
export type BlogDocument = {
  slug: string;
  categoryId: BlogCategoryId;
  coverImage: string;
  author: string;
  content: Partial<Record<Language, BlogText>>;
};

/** An article as it stands in a list. */
export type ArticleSummary = {
  slug: string;
  categoryId: BlogCategoryId;
  category: string;
  title: string;
  description: string;
  image: string;
  minutes: number;
  date: string;
};

/** An article to read, in the language asked for or the only one there is. */
export type Article = ArticleSummary &
  BlogText & {
    author: string;
    publishedAt: string;
    language: Language;
  };

/** The author of every article nobody has put a name to. */
export const blogAuthor = "BlueDeck Blog";

const wordsPerMinute = 200;

export const blogHref = (slug: string) => `/blog/${slug}`;

export function emptyBlogText(): BlogText {
  return {
    title: "",
    description: "",
    imageAlt: "",
    takeaway: "",
    sections: [],
    checklist: [],
    ctaTitle: "",
    ctaDescription: "",
    ctaLabel: "",
    ctaHref: "",
    seoTitle: "",
    seoDescription: "",
  };
}

export function articleIn(
  { slug, categoryId, coverImage, author, content }: BlogDocument,
  language: Language,
  /** Null while nobody can read it yet. */
  publishedAt: string | null,
): Article {
  const written = content[language] ? language : content.en ? "en" : "tr";
  const text = content[written] ?? emptyBlogText();
  const words = [
    text.title,
    text.description,
    text.takeaway,
    ...text.sections.flatMap(({ title, paragraphs, bullets }) => [
      title,
      ...paragraphs,
      ...bullets,
    ]),
    ...text.checklist,
  ]
    .join(" ")
    .trim()
    .split(/\s+/).length;
  return {
    ...text,
    slug,
    categoryId,
    category: blogCategoryNames[written][categoryId],
    image: coverImage,
    minutes: Math.max(1, Math.ceil(words / wordsPerMinute)),
    author: author || blogAuthor,
    publishedAt: publishedAt ?? "",
    date: publishedAt
      ? new Date(publishedAt).toLocaleDateString(
          written === "tr" ? "tr-TR" : "en-GB",
          {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "Europe/Istanbul",
          },
        )
      : "",
    language: written,
  };
}

/** What a list shows; the text of an article is not sent along. */
export function articleSummary({
  slug,
  categoryId,
  category,
  title,
  description,
  image,
  minutes,
  date,
}: Article): ArticleSummary {
  return {
    slug,
    categoryId,
    category,
    title,
    description,
    image,
    minutes,
    date,
  };
}
