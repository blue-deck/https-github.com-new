import { memberPage, onFirstVisit } from "../../../../../lib/pageMetadata";
import { EditJobPost } from "./EditJobPost";

export const generateMetadata = memberPage({
  en: "Edit job post",
  tr: "İlanı düzenle",
});

export const generateStaticParams = onFirstVisit;

export default async function EditJobPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <EditJobPost jobId={(await params).id} />;
}
