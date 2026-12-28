import { memberPage } from "../../lib/pageMetadata";
import { AdministrationPage } from "./AdministrationPage";

export const generateMetadata = memberPage({ en: "Administration", tr: "Yönetim" });

export default function Page() {
  return <AdministrationPage />;
}
