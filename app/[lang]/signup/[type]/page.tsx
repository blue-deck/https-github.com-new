import { notFound } from "next/navigation";
import { accountRoles, isAccountRole } from "../../../lib/accountRoles";
import { memberPage } from "../../../lib/pageMetadata";
import { securityCheckKey } from "../../../lib/turnstileServer";
import { SignupForm } from "./SignupForm";

export const generateMetadata = memberPage({
  en: "Create account",
  tr: "Hesap aç",
});

export const dynamicParams = false;

export function generateStaticParams() {
  return accountRoles.map((type) => ({ type }));
}

export default async function SignupFormPage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  if (!isAccountRole(type)) notFound();
  return <SignupForm role={type} siteKey={securityCheckKey()} />;
}
