import { memberPage } from "../../lib/pageMetadata";
import { AccountSettings } from "./AccountSettings";

export const generateMetadata = memberPage({ en: "Settings", tr: "Ayarlar" });

export default function SettingsPage() {
  return <AccountSettings />;
}
