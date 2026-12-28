import type { ReactNode } from "react";
import { publicPage } from "../../lib/pageMetadata";

export const generateMetadata = publicPage("/about", {
  en: {
    title: "About BlueDeck",
    description:
      "BlueDeck brings professional crew management and software made for yachts together.",
  },
  tr: {
    title: "BlueDeck hakkında",
    description:
      "BlueDeck, profesyonel mürettebat yönetimini ve yatlar için geliştirilen yazılımı bir araya getirir.",
  },
});

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
