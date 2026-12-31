import { publicPage } from "../../lib/pageMetadata";
import { FeaturesPage } from "./FeaturesPage";

export const generateMetadata = publicPage("/features", {
  en: {
    title: "Features: run your yacht in one place | BlueDeck",
    description:
      "Crew, checklists, documents and the IMO crew list of your yacht in one private place.",
  },
  tr: {
    title: "Özellikler: yatınızı tek yerden yönetin | BlueDeck",
    description:
      "Yatınızın ekibi, kontrol listeleri, belgeleri ve IMO mürettebat listesi tek bir özel alanda.",
  },
});

export default function Features() {
  return <FeaturesPage />;
}
