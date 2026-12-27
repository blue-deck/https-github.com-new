import type { ReactNode } from "react";
import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";

export const metadata = createPrivatePageMetadata(
  "Reports | BlueDeck",
  "What members of BlueDeck reported, for administrators.",
);

export default function AdminReportsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
