import { createPrivatePageMetadata } from "../../../lib/privatePageMetadata";
import { NewJobPost } from "./NewJobPost";

export const metadata = createPrivatePageMetadata(
  "New job post | BlueDeck",
  "Write a job post for your yacht.",
);

export default function NewJobPostPage() {
  return <NewJobPost />;
}
