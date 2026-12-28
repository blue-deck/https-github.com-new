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
import { JobPage } from "./JobPage";

export const dynamic = "force-dynamic";

/** The page and its title ask once. A post that is offline is not found. */
const jobPost = cache(async (id: string) => {
  const result = await loadPublicJobPost(id);
  if (result.ok) return result.job;
  if (result.status === 404) notFound();
  throw new Error("The job post could not be loaded.");
});

const words = {
  en: {
    jobs: "Yacht crew jobs",
    description: "Read this job post and apply through BlueDeck.",
  },
  tr: {
    jobs: "Yat iş ilanları",
    description: "İlanı okuyun ve BlueDeck üzerinden başvurun.",
  },
} as const;

export async function generateMetadata(
  page: PageParams<{ id: string }>,
): Promise<Metadata> {
  const job = await jobPost((await page.params).id);
  const language = await languageOf(page);
  const c = words[language];
  return publicMetadata(`/jobs/${job.id}`, language, {
    title: `${positionLabel(job.position, language)} | ${c.jobs} | BlueDeck`,
    description: shortened(job.summary || job.description) || c.description,
  });
}

export default async function Job({ params }: PageParams<{ id: string }>) {
  const job = await jobPost((await params).id);
  return <JobPage key={job.id} job={job} />;
}

function shortened(value: string) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
}
