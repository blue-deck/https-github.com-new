import { memberPage, onFirstVisit } from "../../../../../../lib/pageMetadata";
import { ApplicationPage } from "./ApplicationPage";

export const generateMetadata = memberPage({
  en: "Application",
  tr: "Başvuru",
});

export const generateStaticParams = onFirstVisit;

export default async function JobApplicationPage({
  params,
}: {
  params: Promise<{ id: string; applicationId: string }>;
}) {
  const { id, applicationId } = await params;
  return <ApplicationPage jobId={id} applicationId={applicationId} />;
}
