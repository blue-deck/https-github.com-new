import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { CrewChecklistPage } from "./CrewChecklistPage";

export const generateMetadata = memberPage({ en: "Checklist", tr: "Kontrol listesi" });

export const generateStaticParams = onFirstVisit;

export default function Page() {
  return <CrewChecklistPage />;
}
