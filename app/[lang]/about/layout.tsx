import type { ReactNode } from "react";
import { publicPage } from "../../lib/pageMetadata";

export const generateMetadata = publicPage("/about", {
  en: {
    title: "About BlueDeck",
    description:
      "BlueDeck develops the software that captains, owners and crew use to run a yacht every day.",
  },
  tr: {
    title: "BlueDeck hakkında",
    description:
      "BlueDeck, kaptanların, yat sahiplerinin ve mürettebatın yatı her gün yönettiği yazılımı geliştirir.",
  },
});

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
