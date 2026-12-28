"use client";

import { FileX2 } from "lucide-react";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { ButtonLink } from "../../../../../components/ui/Button";
import { Page, PageHeader } from "../../../../../components/ui/Page";
import {
  EmptyState,
  ErrorState,
  Loading,
} from "../../../../../components/ui/State";
import {
  formatJobListingNumber,
  jobPostState,
  type EmployerJobPost,
} from "../../../../../lib/jobPosts";
import { useMemberData } from "../../../../../lib/memberApi";
import { positionLabel } from "../../../../../lib/yachtLabels";
import { JobPostEditor } from "../../JobPostEditor";
import { JobPostMissing } from "../../JobPostMissing";

const copy = {
  en: {
    back: "Job post",
    title: "Edit job post",
    closedTitle: "This job post is closed",
    closedText:
      "A closed job post stays as it is. Make a copy of it to publish it again.",
    open: "To the job post",
  },
  tr: {
    back: "İlan",
    title: "İlanı düzenle",
    closedTitle: "Bu ilan kapandı",
    closedText:
      "Kapanan ilan değiştirilemez. Yeniden yayınlamak için bir kopyasını oluşturun.",
    open: "İlana git",
  },
};

export function EditJobPost({ jobId }: { jobId: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  const { data, error, reload } = useMemberData<{ job: EmployerJobPost }>(
    `/api/employer/job-posts/${encodeURIComponent(jobId)}`,
    { confirmed: true },
  );
  const job = data?.job;
  const state = job && jobPostState(job);
  return (
    <Page width="narrow">
      <PageHeader
        title={c.title}
        description={
          job
            ? `${positionLabel(job.position, language)} · ${formatJobListingNumber(job.listingNumber)}`
            : undefined
        }
        back={{ href: `/hiring/jobs/${jobId}`, label: c.back }}
      />
      {!job ? (
        !error ? (
          <Loading rows={5} />
        ) : error.status === 404 ? (
          <JobPostMissing />
        ) : (
          <ErrorState onRetry={() => void reload()} />
        )
      ) : state === "draft" || state === "published" ? (
        <JobPostEditor key={job.id} job={job} />
      ) : (
        <EmptyState
          icon={FileX2}
          title={c.closedTitle}
          action={
            <ButtonLink href={`/hiring/jobs/${job.id}`} tone="primary">
              {c.open}
            </ButtonLink>
          }
        >
          {c.closedText}
        </EmptyState>
      )}
    </Page>
  );
}
