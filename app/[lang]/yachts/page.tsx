import { memberPage } from "../../lib/pageMetadata";
import { YachtsPage } from "./YachtsPage";

export const generateMetadata = memberPage({ en: "My yachts", tr: "Yatlarım" });

export default function Page() {
  return <YachtsPage />;
}
