import { memberPage } from "../../../lib/pageMetadata";
import { ContactMessagesPage } from "./ContactMessagesPage";

export const generateMetadata = memberPage({ en: "Support messages", tr: "Destek mesajları" });

export default function Page() {
  return <ContactMessagesPage />;
}
