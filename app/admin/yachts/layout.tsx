import type { ReactNode } from "react";
import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";

export const metadata = createPrivatePageMetadata(
  "Yachts | BlueDeck",
  "All yachts on BlueDeck for administrators.",
);

export default function AdminYachtsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
