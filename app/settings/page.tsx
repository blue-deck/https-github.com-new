import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { AccountSettings } from "./AccountSettings";

export const metadata = createPrivatePageMetadata(
  "Settings | BlueDeck",
  "Your name, e-mail address, account type, language, password and data.",
);

export default function SettingsPage() {
  return <AccountSettings />;
}
