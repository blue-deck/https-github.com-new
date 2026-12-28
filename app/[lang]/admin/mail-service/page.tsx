import { memberPage } from "../../../lib/pageMetadata";
import { MailServicePage } from "./MailServicePage";

export const generateMetadata = memberPage({
  en: "E-mail notifications",
  tr: "E-posta bildirimleri",
});

export default function AdminMailServicePage() {
  return <MailServicePage />;
}
