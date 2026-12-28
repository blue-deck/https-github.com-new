"use client";

import Link from "next/link";
import { useLanguage } from "../../components/LanguageProvider";
import { SaveButton } from "../../components/SaveButton";
import styles from "../../components/search/ListingCard.module.css";
import { ShortFacts } from "../../components/search/ListingHead";
import { LinkHint } from "../../components/ui/LinkHint";
import { deeper } from "../../components/ui/PageMotion";
import type { PublicJobCard } from "../../lib/jobPosts";
import { formatJobSalary } from "../../lib/jobSalary";
import { placeLabel } from "../../lib/places";
import { positionLabel } from "../../lib/yachtLabels";
import { jobFacts } from "./jobFacts";
import { PostedDay } from "./PostedDay";

/** One job post in a list. */
export function JobCard({ job }: { job: PublicJobCard }) {
  const { language } = useLanguage();
  const page = `/jobs/${job.id}`;
  const salary = formatJobSalary(job.salary, language);
  return (
    <article className={styles.card}>
      <div className={styles.head}>
        <div className={styles.name}>
          <h3 className={styles.title}>
            <Link href={page} transitionTypes={deeper}>
              {positionLabel(job.position, language)}
              <LinkHint />
            </Link>
          </h3>
          <p className={styles.detail}>{placeLabel(job.location, language)}</p>
        </div>
        <div className={styles.action}>
          <SaveButton kind="jobs" id={job.id} page={page} look="icon" />
        </div>
      </div>
      <ShortFacts facts={jobFacts(job, language)} />
      <div className={styles.foot}>
        {salary ? <strong>{salary}</strong> : null}
        <PostedDay moment={job.publishedAt} />
      </div>
    </article>
  );
}
