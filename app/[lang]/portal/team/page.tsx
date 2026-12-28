import { memberPage } from "../../../lib/pageMetadata";
import { TeamPage } from "./TeamPage";

export const generateMetadata = memberPage({
  en: "Couple or team",
  tr: "Çift veya ekip",
});

export default function Page() {
  return <TeamPage />;
}
