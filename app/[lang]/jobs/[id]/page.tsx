import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { loadPublicJobPost } from "../../../lib/jobPostsServer";
import {
  languageOf,
  publicMetadata,
  type PageParams,
} from "../../../lib/pageMetadata";
import { positionLabel } from "../../../lib/yachtLabels";
import { parsePublicJob } from "../job-data";
import { JobDetailClient } from "./JobDetailClient";

export const dynamic = "force-dynamic";

const getPublicJobPost = cache(loadPublicJobPost);

const words = {
  en: {
    job: "Job on a yacht",
    jobs: "Yacht crew jobs",
    description: "Read this job post and apply through BlueDeck.",
  },
  tr: {
    job: "Yatta iş",
    jobs: "Yat iş ilanları",
    description: "İlanı okuyun ve BlueDeck üzerinden başvurun.",
  },
} as const;

export async function generateMetadata(
  page: PageParams<{ id: string }>,
): Promise<Metadata> {
  const { id } = await page.params;
  const result = await getPublicJobPost(id);
  if (!result.ok && result.status === 404) notFound();

  const language = await languageOf(page);
  const c = words[language];
  const job = result.ok ? result.job : null;
  return publicMetadata(
    `/jobs/${encodeURIComponent(job?.id ?? id.trim().toLowerCase())}`,
    language,
    {
      title: `${job ? positionLabel(job.position, language) : c.job} | ${c.jobs} | BlueDeck`,
      description:
        shortened(job ? job.summary || job.description : "") || c.description,
    },
  );
}

export default async function JobDetailPage({
  params,
}: PageParams<{ id: string }>) {
  const { id } = await params;
  const result = await getPublicJobPost(id);
  if (!result.ok && result.status === 404) notFound();

  const initialJob = result.ok ? parsePublicJob(result.job) : null;
  if (result.ok && !initialJob) {
    throw new Error("The public job post could not be rendered.");
  }

  const jobId = result.ok ? result.job.id : id.trim().toLowerCase();
  return <JobDetailClient key={jobId} jobId={jobId} initialJob={initialJob} />;
}

function shortened(value: string) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}
