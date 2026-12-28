import type { ReactNode } from "react";
import { publicPage } from "../../lib/pageMetadata";

export const generateMetadata = publicPage("/trust", {
  en: {
    title: "Trust & security | BlueDeck",
    description:
      "How BlueDeck protects accounts, crew profiles and yacht records, and who can see what.",
  },
  tr: {
    title: "Güven ve güvenlik | BlueDeck",
    description:
      "BlueDeck hesapları, mürettebat profillerini ve yat kayıtlarını nasıl korur, kim neyi görür.",
  },
});

export default function TrustLayout({ children }: { children: ReactNode }) {
  return children;
}
