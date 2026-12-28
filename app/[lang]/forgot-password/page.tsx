import { memberPage } from "../../lib/pageMetadata";
import { securityCheckKey } from "../../lib/turnstileServer";
import { ForgotPassword } from "./ForgotPassword";

export const generateMetadata = memberPage({
  en: "Forgot your password?",
  tr: "Şifrenizi unuttunuz mu?",
});

export default function ForgotPasswordPage() {
  return <ForgotPassword siteKey={securityCheckKey()} />;
}
