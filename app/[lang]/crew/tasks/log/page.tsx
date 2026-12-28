import { memberPage } from "../../../../lib/pageMetadata";
import { YachtLogPage } from "./YachtLogPage";

export const generateMetadata = memberPage({ en: "Yacht log", tr: "Yat günlüğü" });

export default function Page() {
  return <YachtLogPage />;
}
