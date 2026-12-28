import type { Metadata } from "next";
import { languageOf, publicMetadata, type PageParams } from "../../lib/pageMetadata";
import { GuidesLibrary } from "./_components/GuidesLibrary";
import { guideBase } from "./_components/guide-index";
import { getPublishedPosts, publishedSummaries } from "./_components/published-guides";

export const dynamic = "force-dynamic";

const words = {
  en: {
    title: "Yacht careers and life on board | BlueDeck Blog",
    description: "Practical advice for your first job on a yacht, a better CV and life on board.",
  },
  tr: {
    title: "Yat kariyeri ve teknede yaşam | BlueDeck Blog",
    description: "Yattaki ilk işiniz, daha iyi bir CV ve teknede yaşam için pratik öneriler.",
  },
};

export async function generateMetadata(page: PageParams): Promise<Metadata> {
  const language = await languageOf(page);
  const metadata = publicMetadata(guideBase, language, words[language]);
  const first = publishedSummaries(await getPublishedPosts())[language][0];
  if (!first) return metadata;
  return {
    ...metadata,
    openGraph: { ...metadata.openGraph, images: [{ url: first.image, alt: first.imageAlt }] },
    twitter: { ...metadata.twitter, images: [first.image] },
  };
}

export default async function GuidesPage() {
  return <GuidesLibrary translations={publishedSummaries(await getPublishedPosts())} />;
}
