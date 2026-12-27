import { redirect } from "next/navigation";

/** Older links; every job post has a page of its own now. */
export default async function JobPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string | string[] }>;
}) {
  const { job } = await searchParams;
  redirect(
    typeof job === "string" && job
      ? `/hiring/jobs/${encodeURIComponent(job)}/edit`
      : "/hiring",
  );
}
