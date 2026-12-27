import { createPrivatePageMetadata } from "../../../../lib/privatePageMetadata";
import { EditJobPost } from "./EditJobPost";

export const metadata = createPrivatePageMetadata(
  "Edit job post | BlueDeck",
  "Change a job post of your yacht.",
);

export default async function EditJobPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <EditJobPost jobId={(await params).id} />;
}
