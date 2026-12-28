import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { securityCheckKey } from "../lib/turnstileServer";
import { ForgotPassword } from "./ForgotPassword";

export const metadata = createPrivatePageMetadata(
  "Forgot your password? | BlueDeck",
  "Ask for a link to set a new password for your BlueDeck account.",
);

export default function ForgotPasswordPage() {
  return <ForgotPassword siteKey={securityCheckKey()} />;
}
