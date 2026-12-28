import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";
import { SiteErrorsPage } from "./SiteErrorsPage";

export const metadata = createPrivatePageMetadata(
  "Site errors | BlueDeck",
  "Where something broke on BlueDeck, for administrators.",
);

export default function AdminSiteErrorsPage() {
  return <SiteErrorsPage />;
}
