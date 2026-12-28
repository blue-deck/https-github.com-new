"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { SaveButton } from "../../components/SaveButton";
import styles from "../../components/search/ListingCard.module.css";
import { LinkHint } from "../../components/ui/LinkHint";
import { deeper } from "../../components/ui/PageMotion";
import { formatDay, formatNearDay } from "../../lib/dates";
import {
  formatJobEmploymentType,
  formatJobYachtLength,
  formatJobYachtProgram,
  formatJobYachtType,
  isJobTeamCouple,
  type PublicJobCard,
} from "../../lib/jobPosts";
import { positionLabel } from "../../lib/yachtLabels";
import { formatJobSalary } from "./job-data";

const isDate = (day: string) => /\d/.test(day);
const copy = {
  en: {
    starts: (day: string) => `Starts ${day}`,
    team: "Couple or team",
    posted: (day: string) =>
      `Posted ${isDate(day) ? day : day.toLocaleLowerCase("en")}`,
  },
  tr: {
    starts: (day: string) => `Başlangıç ${day}`,
    team: "Çift veya ekip",
    posted: (day: string) =>
      isDate(day) ? `Yayın: ${day}` : `${day} yayınlandı`,
  },
};

/** One job post in a list. Only what the employer has filled in is shown. */
export function JobCard({ job }: { job: PublicJobCard }) {
  const { language } = useLanguage();
  const c = copy[language];
  const page = `/jobs/${job.id}`;
  const yacht = [
    job.yachtType && formatJobYachtType(job.yachtType, language),
    job.yachtLength !== null &&
      job.yachtLengthUnit &&
      formatJobYachtLength(job.yachtLength, job.yachtLengthUnit, language),
  ];
  const facts = [
    formatJobEmploymentType(job.employmentType, language),
    yacht.filter(Boolean).join(" · "),
    job.yachtProgram && formatJobYachtProgram(job.yachtProgram, language),
    job.startDate && c.starts(formatDay(job.startDate, language)),
    isJobTeamCouple(job.candidateType) && c.team,
  ];
  const salary = formatJobSalary(job.salary, language);
  return (
    <article className={styles.card} data-i18n-ignore>
      <div className={styles.head}>
        <div className={styles.name}>
          <h3 className={styles.title}>
            <Link href={page} transitionTypes={deeper}>
              {positionLabel(job.position, language)}
              <LinkHint />
            </Link>
          </h3>
          <p className={styles.detail}>{job.location}</p>
        </div>
        <div className={styles.action}>
          <SaveButton kind="jobs" id={job.id} page={page} look="icon" />
        </div>
      </div>
      <ul className={styles.facts}>
        {facts.filter(Boolean).map((fact) => (
          <li key={String(fact)}>{fact}</li>
        ))}
      </ul>
      <div className={styles.foot}>
        {salary ? <strong>{salary}</strong> : null}
        <PostedDay moment={job.publishedAt} />
      </div>
    </article>
  );
}

/** "Today" depends on where somebody is, which only their browser knows. */
function PostedDay({ moment }: { moment: string }) {
  const { language } = useLanguage();
  const day = useSyncExternalStore(
    nothingToFollow,
    () => formatNearDay(moment, language),
    () => formatDay(moment.slice(0, 10), language),
  );
  return <span>{copy[language].posted(day)}</span>;
}

const nothingToFollow = () => () => undefined;
