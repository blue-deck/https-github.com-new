import { redirect } from "next/navigation";

/** The applications are part of the job post's own page now. */
export default async function JobApplicationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  redirect(`/hiring/jobs/${encodeURIComponent((await params).id)}`);
}
