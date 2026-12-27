import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";
import { NotificationSettingsPage } from "./NotificationSettingsPage";

export const metadata = createPrivatePageMetadata(
  "Notification settings | BlueDeck",
  "What BlueDeck tells you about, and how.",
);

export default function SettingsNotificationsPage() {
  return <NotificationSettingsPage />;
}
