import { notFound } from "next/navigation";
import {
  isMarketplaceAccountRole,
  marketplaceAccountRoles,
} from "../../../lib/marketplaceCapabilities";
import { memberPage } from "../../../lib/pageMetadata";
import { securityCheckKey } from "../../../lib/turnstileServer";
import { SignupForm } from "./SignupForm";

export const generateMetadata = memberPage({
  en: "Create account",
  tr: "Hesap aç",
});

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
