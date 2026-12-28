import { createPrivatePageMetadata } from "../lib/privatePageMetadata";
import { securityCheckKey } from "../lib/turnstileServer";
import { LoginForm } from "./LoginForm";

export const metadata = createPrivatePageMetadata(
  "Log in | BlueDeck",
  "Log in to your BlueDeck account.",
);

export default function LoginPage() {
  return <LoginForm siteKey={securityCheckKey()} />;
}
