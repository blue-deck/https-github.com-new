"use client";

import {
  BriefcaseBusiness,
  FileCheck2,
  FilePenLine,
  Megaphone,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { useLanguage } from "../../components/LanguageProvider";
import { ButtonLink } from "../../components/ui/Button";
import {
  Card,
  CardFooter,
  Pill,
  Row,
  Rows,
  type Tone,
} from "../../components/ui/Card";
import { Page, PageHeader, Stack } from "../../components/ui/Page";
import {
  EmptyState,
  ErrorState,
  Loading,
  Note,
} from "../../components/ui/State";
import { useShowMore } from "../../components/ui/useShowMore";
import { formatShortDay } from "../../lib/dates";
import type { Language } from "../../lib/languages";
import { jobPostStateLabel } from "../../lib/jobLabels";
import {
  formatJobListingNumber,
  jobPostDaysLeft,
  jobPostState,
  type EmployerJobPost,
} from "../../lib/jobPosts";
import { useMemberData } from "../../lib/memberApi";
import { placeLabel } from "../../lib/places";
import { positionLabel } from "../../lib/yachtLabels";
import { HiringAccountNotice } from "./HiringAccountNotice";

const copy = {
  en: {
    title: "My job posts",
    text: "Post a position on your yacht and answer the people who apply.",
    dashboard: "Dashboard",
    add: "Post a job",
    online: "Online",
    drafts: "Drafts",
    closed: "Closed",
    daysLeft: (days: number) => (days === 1 ? "last day" : `${days} days left`),
    changed: (day: string) => `changed ${day}`,
    closedOn: (day: string) => `closed ${day}`,
    fresh: (count: number) => `${count} new`,
    applications: (count: number) =>
      count === 1 ? "1 application" : `${count} applications`,
    none: "No applications yet",
    emptyTitle: "Post your first job",
    emptyText:
      "Say who you are looking for. Crew and captains apply with their BlueDeck profile, and you decide here.",
    pausedTitle: "You cannot post jobs at the moment",
    pausedText:
      "Posting was paused for your account. Write to us if you think this is a mistake.",
    contact: "Contact us",
  },
  tr: {
    title: "İlanlarım",
    text: "Yatınızdaki pozisyonu yayınlayın, başvuranlara buradan yanıt verin.",
    dashboard: "Panel",
    add: "İlan ver",
    online: "Yayında",
    drafts: "Taslaklar",
    closed: "Kapananlar",
    daysLeft: (days: number) => (days === 1 ? "son gün" : `${days} gün kaldı`),
    changed: (day: string) => `Değişiklik: ${day}`,
    closedOn: (day: string) => `Kapanış: ${day}`,
    fresh: (count: number) => `${count} yeni`,
    applications: (count: number) => `${count} başvuru`,
    none: "Henüz başvuru yok",
    emptyTitle: "İlk ilanınızı verin",
    emptyText:
      "Kimi aradığınızı yazın. Mürettebat ve kaptanlar BlueDeck profiliyle başvurur, siz buradan karar verirsiniz.",
    pausedTitle: "Şu anda ilan veremezsiniz",
    pausedText:
      "Hesabınız için ilan verme durduruldu. Bir yanlışlık olduğunu düşünüyorsanız bize yazın.",
    contact: "Bize yazın",
  },
};

type JobPostList = {
  capabilities: { canPostJobs: boolean; postingStatus: string };
  jobs: EmployerJobPost[];
  /** Null when the numbers could not be read. */
  applications: Record<string, { total: number; fresh: number }> | null;
};

/** Every job post of the member, the ones that are online first. */
export function JobPosts() {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, loading, reload } = useMemberData<JobPostList>(
    "/api/employer/job-posts",
    { refreshSeconds: 60 },
  );
  const allowed = data?.capabilities.canPostJobs;
  const paused = data?.capabilities.postingStatus === "suspended";
  const groups = groupsOf(data?.jobs || []);

  return (
    <Page width="narrow" busy={loading}>
      <PageHeader
        title={c.title}
        description={c.text}
        back={{ href: "/dashboard", label: c.dashboard }}
        actions={
          allowed && !paused ? (
            <ButtonLink href="/hiring/jobs/new" tone="primary" icon={Plus}>
              {c.add}
            </ButtonLink>
          ) : null
        }
      />
      {!data ? (
        error ? (
          <ErrorState onRetry={() => void reload()} />
        ) : (
          <Loading />
        )
      ) : (
        <Stack>
          {paused ? (
            <Note
              tone="warning"
              title={c.pausedTitle}
              actions={
                <ButtonLink href="/support" size="small">
                  {c.contact}
                </ButtonLink>
              }
            >
              {c.pausedText}
            </Note>
          ) : null}
          {!allowed && !paused && !data.jobs.length ? (
            <HiringAccountNotice />
          ) : !data.jobs.length ? (
            paused ? null : (
              <EmptyState
                icon={BriefcaseBusiness}
                title={c.emptyTitle}
                action={
                  <ButtonLink
                    href="/hiring/jobs/new"
                    tone="primary"
                    icon={Plus}
                  >
                    {c.add}
                  </ButtonLink>
                }
              >
                {c.emptyText}
              </EmptyState>
            )
          ) : (
            (["online", "drafts", "closed"] as const).map((group) =>
              groups[group].length ? (
                <JobPostCard
                  key={group}
                  group={group}
                  jobs={groups[group]}
                  applications={data.applications}
                  language={language}
                />
              ) : null,
            )
          )}
        </Stack>
      )}
    </Page>
  );
}

type Group = "online" | "drafts" | "closed";

const groupLooks: Record<Group, { icon: LucideIcon; tone?: Tone }> = {
  online: { icon: Megaphone },
  drafts: { icon: FilePenLine, tone: "warning" },
  closed: { icon: FileCheck2, tone: "neutral" },
};

function groupsOf(jobs: readonly EmployerJobPost[]) {
  const groups: Record<Group, EmployerJobPost[]> = {
    online: [],
    drafts: [],
    closed: [],
  };
  for (const job of jobs) {
    const state = jobPostState(job);
    groups[
      state === "published" ? "online" : state === "draft" ? "drafts" : "closed"
    ].push(job);
  }
  return groups;
}

function JobPostCard({
  group,
  jobs,
  applications,
  language,
}: {
  group: Group;
  jobs: EmployerJobPost[];
  applications: JobPostList["applications"];
  language: Language;
}) {
  const c = copy[language];
  const { shown, more } = useShowMore(jobs, 15);
  const look = groupLooks[group];
  return (
    <Card title={c[group]}>
      <Rows>
        {shown.map((job) => {
          const count = applications?.[job.id];
          const state = jobPostStateLabel(jobPostState(job), language);
          const facts = [
            formatJobListingNumber(job.listingNumber),
            placeLabel(job.location, language),
            group === "online"
              ? c.daysLeft(jobPostDaysLeft(job))
              : group === "drafts"
                ? c.changed(formatShortDay(job.updatedAt, language))
                : c.closedOn(
                    formatShortDay(job.closedAt || job.expiresAt, language),
                  ),
          ];
          return (
            <Row
              key={job.id}
              href={`/hiring/jobs/${job.id}`}
              icon={look.icon}
              tone={look.tone}
              title={positionLabel(job.position, language)}
              detail={facts.filter(Boolean).join(" · ")}
              trailing={
                <>
                  {group === "closed" ? (
                    <Pill tone={state.tone}>{state.text}</Pill>
                  ) : null}
                  {count?.fresh ? (
                    <Pill tone="info">{c.fresh(count.fresh)}</Pill>
                  ) : null}
                  {group !== "drafts" && count
                    ? count.total
                      ? c.applications(count.total)
                      : group === "online"
                        ? c.none
                        : null
                    : null}
                </>
              }
            />
          );
        })}
      </Rows>
      {more ? <CardFooter>{more}</CardFooter> : null}
    </Card>
  );
}
