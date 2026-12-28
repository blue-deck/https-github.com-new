"use client";

import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "../../components/LanguageProvider";
import { LinkHint } from "../../components/ui/LinkHint";
import { deeper } from "../../components/ui/PageMotion";
import { blogHref, type ArticleSummary } from "../../lib/blog";
import styles from "./BlogCards.module.css";

const copy = {
  en: { minutes: (count: number) => `${count} min read` },
  tr: { minutes: (count: number) => `${count} dk okuma` },
};

/** Articles next to each other; where it is narrow, below each other. */
export function BlogCards({
  articles,
  level: Heading = "h3",
}: {
  articles: ArticleSummary[];
  level?: "h2" | "h3";
}) {
  const c = copy[useLanguage().language];
  return (
    <div className={styles.space}>
      <ul className={styles.cards}>
        {articles.map((article) => (
          <li key={article.slug} className={styles.card}>
            <Image
              src={article.image}
              alt=""
              width={1200}
              height={800}
              sizes="(max-width: 767px) 112px, 362px"
            />
            <div>
              <Heading>
                <Link href={blogHref(article.slug)} transitionTypes={deeper}>
                  {article.title}
                  <LinkHint />
                </Link>
              </Heading>
              <p className={styles.text}>{article.description}</p>
              <p className={styles.about}>
                {article.category} · {c.minutes(article.minutes)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
