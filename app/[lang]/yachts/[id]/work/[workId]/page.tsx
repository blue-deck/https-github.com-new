import { memberPage, onFirstVisit } from "../../../../../lib/pageMetadata";
import { WorkOrderPage } from "./WorkOrderPage";

export const generateMetadata = memberPage({
  en: "Defects and work",
  tr: "Arızalar ve işler",
});

export const generateStaticParams = onFirstVisit;

export default function Page() {
  return <WorkOrderPage />;
}
