import { memberPage } from "../../lib/pageMetadata";
import { DashboardPage } from "./DashboardPage";

export const generateMetadata = memberPage({ en: "Dashboard", tr: "Panel" });

export default function Page() {
  return <DashboardPage />;
}
