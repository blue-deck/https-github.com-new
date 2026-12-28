import type { ReactNode } from "react";
import { publicPage } from "../../lib/pageMetadata";

export const generateMetadata = publicPage(
  "/pricing",
  {
    en: {
      title: "Full CV access | BlueDeck",
      description:
        "Full CV and contact access on BlueDeck will soon be available with a paid membership.",
    },
    tr: {
      title: "Tam CV erişimi | BlueDeck",
      description:
        "BlueDeck’te tam CV ve iletişim erişimi yakında ücretli üyelikle açılacak.",
    },
  },
  {
    robots: { index: false, follow: true },
  },
);

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children;
}
