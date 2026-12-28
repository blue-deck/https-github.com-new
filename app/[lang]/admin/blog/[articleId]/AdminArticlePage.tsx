"use client";

import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Segments } from "../../../../components/ui/Form";
import {
  BackLink,
  Page,
  PageHeader,
  Stack,
} from "../../../../components/ui/Page";
import {
  adminArticleAddress,
  type AdminArticle,
} from "../../../../lib/adminBlog";
import { articleIn } from "../../../../lib/blog";
import type { Language } from "../../../../lib/languages";
import { useMemberData } from "../../../../lib/memberApi";
import { ArticleView } from "../../../blog/ArticleView";
import { articleLanguages } from "../articleLanguages";
import { ArticleStatus } from "./ArticleStatus";
import { NoArticle } from "./NoArticle";

const copy = {
  en: { title: "Blog article", language: "Language of the article" },
  tr: { title: "Blog yazısı", language: "Yazının dili" },
} as const;

/** One article: where it stands, and below that how its readers see it. */
export function AdminArticlePage({ articleId }: { articleId: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{ article: AdminArticle }>(
    adminArticleAddress(articleId),
  );
  const [chosen, setChosen] = useState<Language>(language);
  const back = { href: "/admin/blog", label: "Blog" };
  const article = data?.article;
  if (!article) {
    return (
      <Page width="narrow" busy={!error}>
        <PageHeader title={c.title} back={back} />
        <NoArticle error={error} reload={reload} />
      </Page>
    );
  }
  const read = articleIn(article.document, chosen, article.publishedAt);
  const inBoth = articleLanguages.every(
    ({ value }) => article.document.content[value],
  );
  return (
    <Page width="narrow">
      <BackLink {...back} />
      <Stack>
        <ArticleStatus article={article} />
        {inBoth ? (
          <Segments
            label={c.language}
            options={articleLanguages}
            value={read.language}
            onChange={setChosen}
          />
        ) : null}
        <ArticleView article={read} />
      </Stack>
    </Page>
  );
}
