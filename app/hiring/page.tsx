import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { JobPosts } from "./JobPosts";

export const metadata = createPrivatePageMetadata(
  "My job posts | BlueDeck",
  "Your job posts and the applications they received.",
);

export default function HiringPage() {
  return <JobPosts />;
}
