import { memberPage } from "../../../lib/pageMetadata";
import { AdminYachtsPage } from "./AdminYachtsPage";

export const generateMetadata = memberPage({ en: "Yachts", tr: "Yatlar" });

export default function Page() {
  return <AdminYachtsPage />;
}
