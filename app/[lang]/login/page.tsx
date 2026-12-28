import { memberPage } from "../../lib/pageMetadata";
import { securityCheckKey } from "../../lib/turnstileServer";
import { LoginForm } from "./LoginForm";

export const generateMetadata = memberPage({ en: "Log in", tr: "Giriş yap" });

export default function LoginPage() {
  return <LoginForm siteKey={securityCheckKey()} />;
}
