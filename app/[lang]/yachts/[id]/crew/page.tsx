import { memberPage, onFirstVisit } from "../../../../lib/pageMetadata";
import { YachtCrewPage } from "./YachtCrewPage";

export const generateMetadata = memberPage({ en: "Crew", tr: "Mürettebat" });

export const generateStaticParams = onFirstVisit;

export default function Page() {
  return <YachtCrewPage />;
}
