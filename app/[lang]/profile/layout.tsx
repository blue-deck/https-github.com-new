import type { ReactNode } from "react";
import { memberPage } from "../../lib/pageMetadata";

export const generateMetadata = memberPage({ en: "My profile", tr: "Profilim" });

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return children;
}
