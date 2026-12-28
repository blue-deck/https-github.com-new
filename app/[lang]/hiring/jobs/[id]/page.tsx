import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { JobPostPage } from "./JobPostPage";

export const generateMetadata = memberPage({ en: "Job post", tr: "İlan" });

export const generateStaticParams = onFirstVisit;

export default async function OwnJobPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <JobPostPage jobId={(await params).id} />;
}
