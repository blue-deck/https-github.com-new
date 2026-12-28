import { memberPage } from "../../lib/pageMetadata";
import { ChooseAccountType } from "./ChooseAccountType";

export const generateMetadata = memberPage({
  en: "Create account",
  tr: "Hesap aç",
});

export default function SignupPage() {
  return <ChooseAccountType />;
}
