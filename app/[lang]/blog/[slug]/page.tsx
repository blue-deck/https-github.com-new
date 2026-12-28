import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { blogHref, type Article } from "../../../lib/blog";
import { blogArticle } from "../../../lib/blogPagesServer";
import {
  languageOf,
  onFirstVisit,
  publicMetadata,
  type PageParams,
} from "../../../lib/pageMetadata";
import { absoluteSiteUrl } from "../../../lib/site";
import { ArticlePage } from "./ArticlePage";

// Prepared when somebody opens an article for the first time; a change
// renews it, see pageRenewal.
export const dynamic = "force-static";
export const revalidate = 300;
export const generateStaticParams = onFirstVisit;

type Params = PageParams<{ slug: string }>;

async function opened(page: Params) {
  const found = await blogArticle((await page.params).slug);
  if (!found) notFound();
  return { ...found, read: found.article[await languageOf(page)] };
}

export async function generateMetadata(page: Params): Promise<Metadata> {
  const { read, updatedAt } = await opened(page);
  const metadata = publicMetadata(blogHref(read.slug), read.language, {
    title: read.seoTitle || `${read.title} | BlueDeck Blog`,
    description: read.seoDescription || read.description,
  });
  const images = [{ url: read.image, alt: read.imageAlt }];
  return {
    ...metadata,
    openGraph: {
      ...metadata.openGraph,
      type: "article",
      publishedTime: read.publishedAt,
      modifiedTime: updatedAt ?? read.publishedAt,
      authors: [read.author],
      section: read.category,
      images,
    },
    twitter: { ...metadata.twitter, images },
  };
}

export default async function BlogArticlePage(page: Params) {
  const { read, article, others, updatedAt } = await opened(page);
  return (
    <>
      <ArticlePage article={article} others={others} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: forSearch(read, updatedAt) }}
      />
    </>
  );
}

/** What search engines read about the article. */
function forSearch(article: Article, updatedAt: string | null) {
  const itself = article.author === "BlueDeck Blog";
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.description,
    image: new URL(article.image, absoluteSiteUrl()).href,
    datePublished: article.publishedAt,
    dateModified: updatedAt ?? article.publishedAt,
    author: {
      "@type": itself ? "Organization" : "Person",
      name: article.author,
    },
    publisher: {
      "@type": "Organization",
      name: "BlueDeck",
      url: absoluteSiteUrl(),
    },
    mainEntityOfPage: absoluteSiteUrl(blogHref(article.slug)),
    inLanguage: article.language,
  }).replace(/</g, "\\u003c");
}
