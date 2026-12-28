import type { Metadata } from "next";
import { securityCheckKey } from "../lib/turnstileServer";
import { SupportPage } from "./SupportPage";

const title = "Support | BlueDeck";
const description =
  "Answers about your BlueDeck account, finding work, yachts and privacy, and a form to write to us.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/support" },
  openGraph: {
    title,
    description,
    url: "/support",
    siteName: "BlueDeck",
    type: "website",
    images: ["/og.png"],
  },
};

export default function Support() {
  return <SupportPage siteKey={securityCheckKey()} />;
}
