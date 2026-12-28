import { memberPage } from "../../../lib/pageMetadata";
import { MyDeckPage } from "./MyDeckPage";

export const generateMetadata = memberPage({ en: "My Deck", tr: "My Deck" });

export default function Page() {
  return <MyDeckPage />;
}
