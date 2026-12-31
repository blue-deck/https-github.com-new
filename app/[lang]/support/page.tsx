import { publicPage } from "../../lib/pageMetadata";
import { securityCheckKey } from "../../lib/turnstileServer";
import { SupportPage } from "./SupportPage";

export const generateMetadata = publicPage("/support", {
  en: {
    title: "Support | BlueDeck",
    description:
      "Answers about your BlueDeck account, your yacht, your crew and privacy, and a form to write to us.",
  },
  tr: {
    title: "Destek | BlueDeck",
    description:
      "BlueDeck hesabınız, yatınız, ekibiniz ve gizlilik hakkında yanıtlar ve bize yazabileceğiniz form.",
  },
});

export default function Support() {
  return <SupportPage siteKey={securityCheckKey()} />;
}
