import { memberPage } from "../../../lib/pageMetadata";
import { AdminReportsPage } from "./AdminReportsPage";

export const generateMetadata = memberPage({ en: "Reports", tr: "Şikâyetler" });

export default function Page() {
  return <AdminReportsPage />;
}
