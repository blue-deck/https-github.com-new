import type { ReactNode } from "react";
import { publicPage } from "../../lib/pageMetadata";

export const generateMetadata = publicPage("/yacht-os", {
  en: {
    title: "Yacht-OS: run your yacht in one place | BlueDeck",
    description:
      "Crew, documents, checklists and the daily work on board in one private place.",
  },
  tr: {
    title: "Yacht-OS: yatınızı tek yerden yönetin | BlueDeck",
    description:
      "Mürettebat, belgeler, kontrol listeleri ve teknedeki günlük işler tek bir özel alanda.",
  },
});

export default function YachtOsLayout({ children }: { children: ReactNode }) {
  return children;
}
