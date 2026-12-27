import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Full Crew CV Access | BlueDeck",
  description:
    "Full Crew Portal, CV and contact access on BlueDeck will soon be available with a paid membership.",
  alternates: { canonical: "/pricing" },
  robots: { index: false, follow: true },
};

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children;
}
