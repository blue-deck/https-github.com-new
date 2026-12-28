import { memberPage } from "../../../lib/pageMetadata";
import { SiteErrorsPage } from "./SiteErrorsPage";

export const generateMetadata = memberPage({
  en: "Site errors",
  tr: "Site hataları",
});

export default function AdminSiteErrorsPage() {
  return <SiteErrorsPage />;
}
