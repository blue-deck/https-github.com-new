import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { Messages } from "./Messages";

export const metadata = createPrivatePageMetadata(
  "Messages | BlueDeck",
  "Your conversations on BlueDeck.",
);

export default function MessagesPage() {
  return <Messages />;
}
