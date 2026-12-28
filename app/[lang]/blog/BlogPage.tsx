"use client";

import { BookOpen } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { PublicPage } from "../../components/site/PublicPage";
import { Segments } from "../../components/ui/Form";
import { Stack } from "../../components/ui/Page";
import { EmptyState } from "../../components/ui/State";
import {
  BLOG_CATEGORIES,
  blogCategoryNames,
  type ArticleSummary,
  type BlogCategoryId,
} from "../../lib/blog";
import type { Language } from "../../lib/languages";
import { BlogCards } from "./BlogCards";

const copy = {
  en: {
    intro: "Practical advice for work on yachts and life on board.",
    topic: "Topic",
    all: "All",
    none: "There are no articles yet",
  },
  tr: {
    intro: "Yatlarda çalışmak ve teknede yaşam için pratik öneriler.",
    topic: "Konu",
    all: "Hepsi",
    none: "Henüz yazı yok",
  },
};

/** So few articles are seen at a glance; nobody needs to choose a topic. */
const fewArticles = 6;

export function BlogPage({
  articles,
}: {
  articles: Record<Language, ArticleSummary[]>;
}) {
  const { language } = useLanguage();
  const c = copy[language];
  const [topic, setTopic] = useState<BlogCategoryId | "all">("all");
  const all = articles[language];
  const topics = BLOG_CATEGORIES.filter((id) =>
    all.some(({ categoryId }) => categoryId === id),
  );
  return (
    <PublicPage title="Blog" intro={c.intro}>
      {all.length ? (
        <Stack>
          {all.length > fewArticles && topics.length > 1 ? (
            <Segments
              label={c.topic}
              options={[
                { value: "all", label: c.all },
                ...topics.map((id) => ({
                  value: id,
                  label: blogCategoryNames[language][id],
                })),
              ]}
              value={topic}
              onChange={setTopic}
            />
          ) : null}
          <BlogCards
            level="h2"
            articles={all.filter(
              ({ categoryId }) => topic === "all" || topic === categoryId,
            )}
          />
        </Stack>
      ) : (
        <EmptyState icon={BookOpen} title={c.none} />
      )}
    </PublicPage>
  );
}
