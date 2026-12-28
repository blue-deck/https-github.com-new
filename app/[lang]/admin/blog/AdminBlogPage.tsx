"use client";

import { NotebookPen, Plus } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../components/LanguageProvider";
import { Button } from "../../../components/ui/Button";
import { Card, Pill, Row, Rows } from "../../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../../components/ui/Page";
import { EmptyState, ErrorState, Loading } from "../../../components/ui/State";
import { useShowMore } from "../../../components/ui/useShowMore";
import {
  adminBlogAddress,
  articleStateLabel,
  type AdminArticleRow,
} from "../../../lib/adminBlog";
import { blogCategoryNames } from "../../../lib/blog";
import { formatDay } from "../../../lib/dates";
import { useMemberData } from "../../../lib/memberApi";
import { AdministratorsOnly } from "../AdministratorsOnly";
import { NewArticleDialog } from "./NewArticleDialog";

const copy = {
  en: {
    text: "Write articles, see how they look and publish them.",
    back: "Administration",
    add: "New article",
    none: "No articles yet",
    noneText:
      "Begin with a title. Nobody sees an article before you publish it.",
  },
  tr: {
    text: "Yazıları hazırlayın, nasıl göründüğüne bakın ve yayınlayın.",
    back: "Yönetim",
    add: "Yeni yazı",
    none: "Henüz yazı yok",
    noneText:
      "Bir başlıkla başlayın. Siz yayınlayana kadar yazıyı kimse görmez.",
  },
} as const;

/** All articles, those worked on last first. */
export function AdminBlogPage() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{
    articles: AdminArticleRow[];
  }>(adminBlogAddress);
  const [adding, setAdding] = useState(false);
  const { shown, more } = useShowMore(data?.articles || []);
  const add = (
    <Button tone="primary" icon={Plus} onClick={() => setAdding(true)}>
      {c.add}
    </Button>
  );
  return (
    <Page width="narrow" busy={!data && !error}>
      <PageHeader
        title="Blog"
        description={c.text}
        back={{ href: "/admin", label: c.back }}
        actions={data?.articles.length ? add : null}
      />
      {error?.status === 403 ? (
        <AdministratorsOnly />
      ) : !data ? (
        error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <Loading />
        )
      ) : shown.length ? (
        <Stack>
          <Card>
            <Rows>
              {shown.map(({ id, state, titles, categoryId, updatedAt }) => {
                const { tone, text } = articleStateLabel(state, language);
                return (
                  <Row
                    key={id}
                    href={`/admin/blog/${id}`}
                    icon={NotebookPen}
                    title={titles[language] || titles.en || titles.tr || "–"}
                    detail={[
                      blogCategoryNames[language][categoryId],
                      formatDay(updatedAt, language),
                    ].join(" · ")}
                    trailing={<Pill tone={tone}>{text}</Pill>}
                  />
                );
              })}
            </Rows>
          </Card>
          {more}
        </Stack>
      ) : (
        <EmptyState icon={NotebookPen} title={c.none} action={add}>
          {c.noneText}
        </EmptyState>
      )}
      {adding ? <NewArticleDialog onClose={() => setAdding(false)} /> : null}
    </Page>
  );
}
