import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { Notifications } from "./Notifications";

export const metadata = createPrivatePageMetadata(
  "Notifications | BlueDeck",
  "What is new for you on BlueDeck.",
);

export default function NotificationsPage() {
  return <Notifications />;
}
