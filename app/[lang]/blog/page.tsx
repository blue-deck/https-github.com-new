import type { Metadata } from "next";
import { blogArticles } from "../../lib/blogPagesServer";
import {
  languageOf,
  publicMetadata,
  type PageParams,
} from "../../lib/pageMetadata";
import { preparedContent } from "../../lib/pageRenewal";
import { BlogPage } from "./BlogPage";

// Prepared ahead; a change of an article renews it, see pageRenewal.
export const dynamic = "force-static";
export const revalidate = 300;

const words = {
  en: {
    title: "Yacht careers and life on board | BlueDeck Blog",
    description:
      "Practical advice for your first job on a yacht, a better CV and life on board.",
  },
  tr: {
    title: "Yat kariyeri ve teknede yaşam | BlueDeck Blog",
    description:
      "Yattaki ilk işiniz, daha iyi bir CV ve teknede yaşam için pratik öneriler.",
  },
};

const articles = () =>
  preparedContent("blog", blogArticles, { en: [], tr: [] });

export async function generateMetadata(page: PageParams): Promise<Metadata> {
  const language = await languageOf(page);
  const metadata = publicMetadata("/blog", language, words[language]);
  const [newest] = (await articles())[language];
  if (!newest) return metadata;
  const images = [newest.image];
  return {
    ...metadata,
    openGraph: { ...metadata.openGraph, images },
    twitter: { ...metadata.twitter, images },
  };
}

export default async function Blog() {
  return <BlogPage articles={await articles()} />;
}
