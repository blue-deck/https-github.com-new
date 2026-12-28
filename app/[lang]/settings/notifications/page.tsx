import { memberPage } from "../../../lib/pageMetadata";
import { NotificationSettingsPage } from "./NotificationSettingsPage";

export const generateMetadata = memberPage({
  en: "Notification settings",
  tr: "Bildirim ayarları",
});

export default function SettingsNotificationsPage() {
  return <NotificationSettingsPage />;
}
