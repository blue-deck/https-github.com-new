import { LegalDocument } from "../../components/LegalDocument";
import { privacyPolicyVersion } from "../../lib/legalPolicies";
import { privacyContent } from "./content";

export default function PrivacyPage() {
  return (
    <LegalDocument version={privacyPolicyVersion} content={privacyContent} />
  );
}
