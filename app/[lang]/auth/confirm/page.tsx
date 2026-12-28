import { memberPage } from "../../../lib/pageMetadata";
import { ConfirmLink } from "./ConfirmLink";

export const generateMetadata = memberPage({
  en: "Confirm your e-mail",
  tr: "E-postanızı onaylayın",
});

export default function ConfirmPage() {
  return <ConfirmLink />;
}
