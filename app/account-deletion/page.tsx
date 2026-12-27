import type { Metadata } from "next";
import { LegalDocument } from "../components/LegalDocument";
import { accountDeletionContent } from "./content";

export const metadata: Metadata = {
  title: "Delete your account | BlueDeck",
  description:
    "How to delete your BlueDeck account and your data, what is deleted and what stays.",
  alternates: { canonical: "/account-deletion" },
};

export default function AccountDeletionPage() {
  return <LegalDocument content={accountDeletionContent} />;
}
