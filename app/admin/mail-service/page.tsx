import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";
import { MailServicePage } from "./MailServicePage";

export const metadata = createPrivatePageMetadata(
  "E-mail notifications | BlueDeck",
  "The service that sends BlueDeck's notifications by e-mail.",
);

export default function AdminMailServicePage() {
  return <MailServicePage />;
}
