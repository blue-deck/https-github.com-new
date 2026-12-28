"use client";

import { Inbox } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "../../../../components/LanguageProvider";
import { Button, ButtonLink } from "../../../../components/ui/Button";
import {
  Card,
  CardBody,
  CardFooter,
  CardHint,
  Pill,
  Row,
  Rows,
} from "../../../../components/ui/Card";
import { Segments } from "../../../../components/ui/Form";
import { EmptyState, Loading, Note } from "../../../../components/ui/State";
import { formatMoment } from "../../../../lib/dates";
import type { Language } from "../../../../lib/languages";
import {
  jobApplicationStatuses,
  type EmployerJobApplication,
  type EmployerJobApplicationPage,
  type JobApplicationStatus,
} from "../../../../lib/jobApplications";
import {
  applicantName,
  employerApplicationLabel,
} from "../../../../lib/jobLabels";
import { useMemberData } from "../../../../lib/memberApi";
import { positionLabel } from "../../../../lib/yachtLabels";

const copy = {
  en: {
    title: "Applications",
    show: "Show applications",
    all: "All",
    experience: (years: number) =>
      years === 1 ? "1 year of experience" : `${years} years of experience`,
    emptyTitle: "No applications yet",
    emptyText:
      "Applicants appear here. Share the job post to reach more people.",
    more: "Show more",
    retry: "Try again",
    failed: "The applications could not be loaded.",
    pausedTitle: "Applications are not available",
    pausedText:
      "Posting was paused for your account. Write to us if you think this is a mistake.",
    contact: "Contact us",
  },
  tr: {
    title: "Başvurular",
    show: "Gösterilecek başvurular",
    all: "Tümü",
    experience: (years: number) => `${years} yıl deneyim`,
    emptyTitle: "Henüz başvuru yok",
    emptyText:
      "Başvuranlar burada görünür. Daha çok kişiye ulaşmak için ilanı paylaşın.",
    more: "Daha fazla göster",
    retry: "Yeniden dene",
    failed: "Başvurular yüklenemedi.",
    pausedTitle: "Başvurular açılamıyor",
    pausedText:
      "Hesabınız için ilan verme durduruldu. Bir yanlışlık olduğunu düşünüyorsanız bize yazın.",
    contact: "Bize yazın",
  },
};

type Filter = JobApplicationStatus | "all";

const applicationsPath = (jobId: string, filter: Filter, cursor = "") => {
  const search = new URLSearchParams();
  if (filter !== "all") search.set("status", filter);
  if (cursor) search.set("cursor", cursor);
  const question = search.toString();
  return `/api/employer/job-posts/${jobId}/applications${question && `?${question}`}`;
};

/** Who applied, newest first, with one tap to the person. */
export function JobPostApplications({ jobId }: { jobId: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const [filter, setFilter] = useState<Filter>("all");
  const { data, error, loading, reload } =
    useMemberData<EmployerJobApplicationPage>(applicationsPath(jobId, "all"), {
      refreshSeconds: 60,
    });

  if (!data) {
    return (
      <Card title={c.title}>
        {loading ? (
          <Loading rows={3} inCard />
        ) : (
          <CardBody>
            {error?.code === "posting_unavailable" ? (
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
            ) : (
              <Note
                tone="danger"
                actions={
                  <Button size="small" onClick={() => void reload()}>
                    {c.retry}
                  </Button>
                }
              >
                {c.failed}
              </Note>
            )}
          </CardBody>
        )}
      </Card>
    );
  }

  if (!data.total) {
    return (
      <EmptyState icon={Inbox} title={c.emptyTitle}>
        {c.emptyText}
      </EmptyState>
    );
  }

  const present = jobApplicationStatuses.filter(
    (status) => data.counts[status],
  );
  // The last application of a group may just have moved to another one.
  const shown = filter === "all" || data.counts[filter] ? filter : "all";
  return (
    <Card title={c.title}>
      {present.length > 1 ? (
        <Segments<Filter>
          label={c.show}
          value={shown}
          onChange={setFilter}
          options={[
            { value: "all", label: c.all, count: data.total },
            ...present.map((status) => ({
              value: status,
              label: employerApplicationLabel(status, language).text,
              count: data.counts[status],
            })),
          ]}
        />
      ) : null}
      <ApplicationRows
        key={shown}
        jobId={jobId}
        filter={shown}
        language={language}
      />
    </Card>
  );
}

/**
 * One page of the list. The next page is another one of these below it, so
 * that a new application on top never makes one in the middle disappear.
 */
function ApplicationRows({
  jobId,
  filter,
  cursor,
  language,
}: {
  jobId: string;
  filter: Filter;
  cursor?: string;
  language: Language;
}) {
  const c = copy[language];
  const [open, setOpen] = useState(false);
  const { data, error, reload } = useMemberData<EmployerJobApplicationPage>(
    applicationsPath(jobId, filter, cursor),
  );
  if (!data) {
    return error ? (
      <CardFooter>
        <CardHint>{c.failed}</CardHint>
        <Button size="small" onClick={() => void reload()}>
          {c.retry}
        </Button>
      </CardFooter>
    ) : (
      <Loading rows={3} inCard />
    );
  }
  return (
    <>
      <Rows>
        {data.applications.map((application) => (
          <ApplicationRow
            key={application.id}
            jobId={jobId}
            application={application}
            language={language}
          />
        ))}
      </Rows>
      {!data.nextCursor ? null : open ? (
        <ApplicationRows
          jobId={jobId}
          filter={filter}
          cursor={data.nextCursor}
          language={language}
        />
      ) : (
        <CardFooter>
          <Button tone="quiet" wide onClick={() => setOpen(true)}>
            {c.more}
          </Button>
        </CardFooter>
      )}
    </>
  );
}

function ApplicationRow({
  jobId,
  application,
  language,
}: {
  jobId: string;
  application: EmployerJobApplication;
  language: Language;
}) {
  const c = copy[language];
  const { candidate, members } = application;
  const status = employerApplicationLabel(application.status, language);
  const years = Math.floor(candidate.experienceYears);
  const people =
    members.length > 1
      ? members
          .map(({ candidate: { displayName } }) =>
            applicantName(displayName, language),
          )
          .join(" + ")
      : candidate.displayName;
  const facts = [
    members.length > 1
      ? [
          ...new Set(
            members.map((member) =>
              positionLabel(member.candidate.currentPosition, language),
            ),
          ),
        ]
          .filter(Boolean)
          .join(" + ")
      : positionLabel(candidate.currentPosition, language),
    years ? c.experience(years) : "",
    formatMoment(application.submittedAt, language),
  ];
  return (
    <Row
      href={`/hiring/jobs/${jobId}/applications/${application.id}`}
      initials={candidate.initials}
      photo={candidate.profilePhotoUrl}
      title={people}
      detail={facts.filter(Boolean).join(" · ")}
      trailing={<Pill tone={status.tone}>{status.text}</Pill>}
    />
  );
}
