import type { ReactNode } from "react";
import { publicPage } from "../../lib/pageMetadata";

export const generateMetadata = publicPage("/privacy", {
  en: {
    title: "Privacy Policy | BlueDeck",
    description:
      "What information BlueDeck keeps, who can see it, how long it stays and what you can do.",
  },
  tr: {
    title: "Gizlilik Politikası | BlueDeck",
    description:
      "BlueDeck hangi bilgileri saklar, bunları kim görür, ne kadar süre tutar ve siz neler yapabilirsiniz.",
  },
});

export default function PrivacyLayout({ children }: { children: ReactNode }) {
  return children;
}
