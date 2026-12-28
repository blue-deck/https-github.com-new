"use client";

import Image from "next/image";
import Link from "next/link";
import { useLanguage } from "../../components/LanguageProvider";
import { LinkHint } from "../../components/ui/LinkHint";
import { deeper } from "../../components/ui/PageMotion";
import { guideHref, type GuideSummary } from "./_components/guide-index";
import styles from "./BlogCards.module.css";

const copy = {
  en: { minutes: (count: number) => `${count} min read` },
  tr: { minutes: (count: number) => `${count} dk okuma` },
};

/** Articles of the blog next to each other; on phones below each other. */
export function BlogCards({ posts }: { posts: GuideSummary[] }) {
  const c = copy[useLanguage().language];
  return (
    <ul className={styles.cards}>
      {posts.map((post) => (
        <li key={post.slug} className={styles.card}>
          <Image
            src={post.image}
            alt=""
            width={1200}
            height={800}
            sizes="(max-width: 767px) 112px, 362px"
          />
          <div>
            <h3>
              <Link href={guideHref(post.slug)} transitionTypes={deeper}>
                {post.title}
                <LinkHint />
              </Link>
            </h3>
            <p className={styles.text}>{post.description}</p>
            <p className={styles.about}>
              {post.category} · {c.minutes(post.minutes)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
