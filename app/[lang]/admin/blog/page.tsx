import { memberPage } from "../../../lib/pageMetadata";
import { BlogStudioPage } from "./BlogStudioPage";

export const generateMetadata = memberPage({ en: "Blog", tr: "Blog" });

export default function Page() {
  return <BlogStudioPage />;
}
