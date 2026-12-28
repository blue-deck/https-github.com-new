import { notFound } from "next/navigation";
import {
  isMarketplaceAccountRole,
  marketplaceAccountRoles,
} from "../../lib/marketplaceCapabilities";
import { createPrivatePageMetadata } from "../../lib/privatePageMetadata";
import { securityCheckKey } from "../../lib/turnstileServer";
import { SignupForm } from "./SignupForm";

export const metadata = createPrivatePageMetadata(
  "Create an account | BlueDeck",
  "Open a BlueDeck account with your e-mail address.",
);

export const dynamicParams = false;

export function generateStaticParams() {
  return marketplaceAccountRoles.map((type) => ({ type }));
}

export default async function SignupFormPage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  if (!isMarketplaceAccountRole(type)) notFound();
  return <SignupForm role={type} siteKey={securityCheckKey()} />;
}
