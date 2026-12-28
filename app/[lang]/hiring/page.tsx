import { memberPage } from "../../lib/pageMetadata";
import { JobPosts } from "./JobPosts";

export const generateMetadata = memberPage({
  en: "My job posts",
  tr: "İlanlarım",
});

export default function HiringPage() {
  return <JobPosts />;
}
