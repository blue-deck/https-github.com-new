import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { ImoCrewListPage } from "./ImoCrewListPage";

export const generateMetadata = memberPage({ en: "IMO crew list", tr: "IMO mürettebat listesi" });

export const generateStaticParams = onFirstVisit;

export default function Page() {
  return <ImoCrewListPage />;
}
