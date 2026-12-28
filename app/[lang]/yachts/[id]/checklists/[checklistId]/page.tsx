import { memberPage, onFirstVisit } from "../../../../../lib/pageMetadata";
import { ChecklistPage } from "./ChecklistPage";

export const generateMetadata = memberPage({ en: "Checklist", tr: "Kontrol listesi" });

export const generateStaticParams = onFirstVisit;

export default function Page() {
  return <ChecklistPage />;
}
