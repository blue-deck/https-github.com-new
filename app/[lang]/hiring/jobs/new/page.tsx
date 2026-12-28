import { memberPage } from "../../../../lib/pageMetadata";
import { NewJobPost } from "./NewJobPost";

export const generateMetadata = memberPage({
  en: "New job post",
  tr: "Yeni ilan",
});

export default function NewJobPostPage() {
  return <NewJobPost />;
}
