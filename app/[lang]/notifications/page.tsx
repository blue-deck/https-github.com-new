import { memberPage } from "../../lib/pageMetadata";
import { Notifications } from "./Notifications";

export const generateMetadata = memberPage({
  en: "Notifications",
  tr: "Bildirimler",
});

export default function NotificationsPage() {
  return <Notifications />;
}
