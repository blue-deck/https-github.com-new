import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { AccountDeleted } from "./AccountDeleted";

export const metadata = createPrivatePageMetadata(
  "Account deleted | BlueDeck",
  "Your BlueDeck account was deleted.",
);

export default function AccountDeletedPage() {
  return <AccountDeleted />;
}
