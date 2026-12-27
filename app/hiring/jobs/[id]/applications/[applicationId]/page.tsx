import { createPrivatePageMetadata } from "../../../../../lib/privatePageMetadata";
import { ApplicationPage } from "./ApplicationPage";

export const metadata = createPrivatePageMetadata(
  "Application | BlueDeck",
  "An application for one of your job posts.",
);

export default async function JobApplicationPage({
  params,
}: {
  params: Promise<{ id: string; applicationId: string }>;
}) {
  const { id, applicationId } = await params;
  return <ApplicationPage jobId={id} applicationId={applicationId} />;
}
