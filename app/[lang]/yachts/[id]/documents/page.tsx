import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { DocumentsPage } from "./DocumentsPage";

export const generateMetadata = memberPage({ en: "Documents", tr: "Belgeler" });

export const generateStaticParams = onFirstVisit;

export default function Page() {
  return <DocumentsPage />;
}
