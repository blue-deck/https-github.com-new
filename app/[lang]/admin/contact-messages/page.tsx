import { memberPage } from "../../../lib/pageMetadata";
import { SupportMessagesPage } from "./SupportMessagesPage";

export const generateMetadata = memberPage({
  en: "Support messages",
  tr: "Destek mesajları",
});

export default function AdminSupportMessagesPage() {
  return <SupportMessagesPage />;
}
