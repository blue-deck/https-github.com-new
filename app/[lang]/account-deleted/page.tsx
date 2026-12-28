import { memberPage } from "../../lib/pageMetadata";
import { AccountDeleted } from "./AccountDeleted";

export const generateMetadata = memberPage({
  en: "Account deleted",
  tr: "Hesap silindi",
});

export default function AccountDeletedPage() {
  return <AccountDeleted />;
}
