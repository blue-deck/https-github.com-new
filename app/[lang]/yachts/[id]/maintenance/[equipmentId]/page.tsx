import { memberPage, onFirstVisit } from "../../../../../lib/pageMetadata";
import { EquipmentPage } from "./EquipmentPage";

export const generateMetadata = memberPage({
  en: "Equipment",
  tr: "Ekipman",
});

export const generateStaticParams = onFirstVisit;

export default function Page() {
  return <EquipmentPage />;
}
