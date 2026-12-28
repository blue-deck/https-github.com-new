import type { ReactNode } from "react";
import { publicPage } from "../../lib/pageMetadata";

export const generateMetadata = publicPage("/terms", {
  en: {
    title: "Terms of Use | BlueDeck",
    description:
      "The terms for using BlueDeck accounts, crew services and private yacht workspaces.",
  },
  tr: {
    title: "Kullanım Şartları | BlueDeck",
    description:
      "BlueDeck hesaplarını, mürettebat hizmetlerini ve özel yat alanlarını kullanma koşulları.",
  },
});

export default function TermsLayout({ children }: { children: ReactNode }) {
  return children;
}
