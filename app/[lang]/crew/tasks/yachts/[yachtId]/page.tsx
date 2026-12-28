import { memberPage, onFirstVisit } from "../../../../../lib/pageMetadata";
import { CrewYachtPage } from "./CrewYachtPage";

export const generateMetadata = memberPage({ en: "Yacht", tr: "Yat" });

export const generateStaticParams = onFirstVisit;

export default function Page() {
  return <CrewYachtPage />;
}
