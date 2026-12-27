import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";
import { ConfirmLink } from "./ConfirmLink";

export const metadata = createPrivatePageMetadata(
  "Confirm your e-mail | BlueDeck",
  "Confirms the address a link from BlueDeck was sent to.",
);

export default function ConfirmPage() {
  return <ConfirmLink />;
}
