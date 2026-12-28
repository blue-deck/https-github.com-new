import { memberPage, onFirstVisit } from "../../../lib/pageMetadata";
import { YachtPage } from "./YachtPage";

export const generateMetadata = memberPage({ en: "Yacht", tr: "Yat" });

export const generateStaticParams = onFirstVisit;

export default function Page() {
  return <YachtPage />;
}
