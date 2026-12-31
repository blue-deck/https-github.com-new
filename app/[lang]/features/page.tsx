import { publicPage } from "../../lib/pageMetadata";
import { FeaturesPage } from "./FeaturesPage";

export const generateMetadata = publicPage("/features", {
  en: {
    title: "Features: run your yacht in one place | BlueDeck",
    description:
      "Defects, maintenance, checklists, inventory, logbook, hours of rest, expenses and documents of your yacht in one private place.",
  },
  tr: {
    title: "Özellikler: yatınızı tek yerden yönetin | BlueDeck",
    description:
      "Yatınızın arızaları, bakımı, kontrol listeleri, envanteri, seyir defteri, dinlenme saatleri, masrafları ve belgeleri tek bir özel alanda.",
  },
});

export default function Features() {
  return <FeaturesPage />;
}
