import { memberPage } from "../../../lib/pageMetadata";
import { MyDeckPage } from "./MyDeckPage";

export const generateMetadata = memberPage({ en: "My Deck", tr: "Güvertem" });

export default function Page() {
  return <MyDeckPage />;
}
