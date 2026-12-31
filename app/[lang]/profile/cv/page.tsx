import { memberPage } from "../../../lib/pageMetadata";
import { CvPage } from "./CvPage";

export const generateMetadata = memberPage({ en: "My CV", tr: "CV’m" });

export default function OwnCvPage() {
  return <CvPage />;
}
