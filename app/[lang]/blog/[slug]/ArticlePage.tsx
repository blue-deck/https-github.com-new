"use client";

import { useLanguage } from "../../../components/LanguageProvider";
import { SiteFooter } from "../../../components/site/SiteFooter";
import { Page } from "../../../components/ui/Page";
import type { BlogArticle } from "../../../lib/blogPagesServer";
import { ArticleView } from "../ArticleView";
import { BlogCards } from "../BlogCards";
import styles from "../article.module.css";

const more = { en: "More articles", tr: "Diğer yazılar" };

export function ArticlePage({
  article,
  others,
}: Pick<BlogArticle, "article" | "others">) {
  const { language } = useLanguage();
  return (
    <>
      <Page width="narrow">
        <ArticleView
          article={article[language]}
          back={{ href: "/blog", label: "Blog" }}
        />
        {others[language].length ? (
          <section className={styles.others}>
            <h2>{more[language]}</h2>
            <BlogCards articles={others[language]} />
          </section>
        ) : null}
      </Page>
      <SiteFooter />
    </>
  );
}
