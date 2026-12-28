import { LegalDocument } from "../../components/LegalDocument";
import { publicPage } from "../../lib/pageMetadata";
import { accountDeletionContent } from "./content";

export const generateMetadata = publicPage("/account-deletion", {
  en: {
    title: "Delete your account | BlueDeck",
    description:
      "How to delete your BlueDeck account and your data, what is deleted and what stays.",
  },
  tr: {
    title: "Hesabınızı silin | BlueDeck",
    description:
      "BlueDeck hesabınızı ve verilerinizi nasıl silersiniz, neler silinir ve neler kalır.",
  },
});

export default function AccountDeletionPage() {
  return <LegalDocument content={accountDeletionContent} />;
}
