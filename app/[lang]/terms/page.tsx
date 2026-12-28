import { LegalDocument } from "../../components/LegalDocument";
import { termsOfUseVersion } from "../../lib/legalPolicies";
import { termsContent } from "./content";

export default function TermsPage() {
  return <LegalDocument version={termsOfUseVersion} content={termsContent} />;
}
