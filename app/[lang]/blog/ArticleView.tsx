import Image from "next/image";
import { CheckList, ClosingCall } from "../../components/site/blocks";
import { ButtonLink } from "../../components/ui/Button";
import { Card, CardBody } from "../../components/ui/Card";
import { PageHeader } from "../../components/ui/Page";
import type { Article } from "../../lib/blog";
import styles from "./article.module.css";

const copy = {
  en: {
    minutes: (count: number) => `${count} min read`,
    checklist: "Checklist",
  },
  tr: {
    minutes: (count: number) => `${count} dk okuma`,
    checklist: "Kontrol listesi",
  },
};

/** An article to read. Its labels speak the language it is written in. */
export function ArticleView({
  article,
  back,
}: {
  article: Article;
  back?: { href: string; label: string };
}) {
  const c = copy[article.language];
  const about = [article.category, article.date, c.minutes(article.minutes)];
  return (
    <article lang={article.language} className={styles.article}>
      <PageHeader
        size="large"
        back={back}
        title={article.title}
        description={
          <>
            {article.description}
            <span className={styles.about}>
              {about.filter(Boolean).join(" · ")}
            </span>
          </>
        }
      />
      {article.image ? (
        <Image
          className={styles.cover}
          src={article.image}
          alt={article.imageAlt}
          width={1440}
          height={960}
          sizes="(max-width: 767px) 100vw, 760px"
          preload
        />
      ) : null}
      <div className={styles.text}>
        {article.takeaway ? (
          <p className={styles.takeaway}>{article.takeaway}</p>
        ) : null}
        {article.sections.map(({ id, title, paragraphs, bullets }) => (
          <section key={id} id={id}>
            <h2>{title}</h2>
            {paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
            {bullets?.length ? (
              <ul>
                {bullets.map((bullet, index) => (
                  <li key={index}>{bullet}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>
      {article.checklist.length ? (
        <Card title={c.checklist}>
          <CardBody>
            <CheckList items={article.checklist} />
          </CardBody>
        </Card>
      ) : null}
      {article.ctaTitle && article.ctaHref && article.ctaLabel ? (
        <ClosingCall title={article.ctaTitle} text={article.ctaDescription}>
          <ButtonLink href={article.ctaHref} tone="primary">
            {article.ctaLabel}
          </ButtonLink>
        </ClosingCall>
      ) : null}
    </article>
  );
}
