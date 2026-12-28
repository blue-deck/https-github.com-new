import { memberPage } from "../../../lib/pageMetadata";
import { MailServicePage } from "./MailServicePage";

export const generateMetadata = memberPage({
  en: "Email notifications",
  tr: "E-posta bildirimleri",
});

export default function AdminMailServicePage() {
  return <MailServicePage />;
}
