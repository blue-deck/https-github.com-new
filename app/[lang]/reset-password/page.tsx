import { memberPage } from "../../lib/pageMetadata";
import { ResetPassword } from "./ResetPassword";

export const generateMetadata = memberPage({
  en: "Set a new password",
  tr: "Yeni şifre belirle",
});

export default function ResetPasswordPage() {
  return <ResetPassword />;
}
