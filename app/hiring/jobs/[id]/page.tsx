import { createPrivatePageMetadata } from "../../../lib/privatePageMetadata";
import { JobPostPage } from "./JobPostPage";

export const metadata = createPrivatePageMetadata(
  "Job post | BlueDeck",
  "One of your job posts and the applications it received.",
);

export default async function OwnJobPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <JobPostPage jobId={(await params).id} />;
}
