import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { ResetPassword } from "./ResetPassword";

export const metadata = createPrivatePageMetadata(
  "Set a new password | BlueDeck",
  "Set a new password for your BlueDeck account.",
);

export default function ResetPasswordPage() {
  return <ResetPassword />;
}
