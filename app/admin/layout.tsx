import type { ReactNode } from "react";
import { createPrivatePageMetadata } from "../lib/privatePageMetadata";

export const metadata = createPrivatePageMetadata(
  "Administration | BlueDeck",
  "The administration pages of BlueDeck.",
);

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
