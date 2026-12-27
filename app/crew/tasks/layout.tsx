import type { ReactNode } from "react";
import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";

export const metadata = createPrivatePageMetadata(
  "My Deck | BlueDeck",
  "Your yacht invitations, checklists and shared documents.",
);

export default function CrewTasksLayout({ children }: { children: ReactNode }) {
  return children;
}
