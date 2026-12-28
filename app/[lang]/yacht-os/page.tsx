import { publicPage } from "../../lib/pageMetadata";
import { YachtOsPage } from "./YachtOsPage";

export const generateMetadata = publicPage("/yacht-os", {
  en: {
    title: "Yacht-OS: run your yacht in one place | BlueDeck",
    description:
      "Crew, checklists, documents and the IMO crew list of your yacht in one private place.",
  },
  tr: {
    title: "Yacht-OS: yatınızı tek yerden yönetin | BlueDeck",
    description:
      "Yatınızın ekibi, kontrol listeleri, belgeleri ve IMO mürettebat listesi tek bir özel alanda.",
  },
});

export default function YachtOs() {
  return <YachtOsPage />;
}
