"use client";

import { useLanguage } from "../../../../../components/LanguageProvider";
import { Page, PageHeader } from "../../../../../components/ui/Page";
import {
  adminArticleAddress,
  type AdminArticle,
} from "../../../../../lib/adminBlog";
import { useMemberData } from "../../../../../lib/memberApi";
import { NoArticle } from "../NoArticle";
import { ArticleEditor } from "./ArticleEditor";

const copy = {
  en: {
    title: "Edit article",
    text: "Readers see your changes only after you publish them.",
    back: "Article",
  },
  tr: {
    title: "Yazıyı düzenle",
    text: "Okuyucular değişiklikleri ancak siz yayınlayınca görür.",
    back: "Yazı",
  },
} as const;

export function EditArticle({ articleId }: { articleId: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{ article: AdminArticle }>(
    adminArticleAddress(articleId),
    { confirmed: true },
  );
  return (
    <Page width="narrow" busy={!data && !error}>
      <PageHeader
        title={c.title}
        description={c.text}
        back={{ href: `/admin/blog/${articleId}`, label: c.back }}
      />
      {data ? (
        <ArticleEditor key={data.article.id} article={data.article} />
      ) : (
        <NoArticle error={error} reload={reload} />
      )}
    </Page>
  );
}
