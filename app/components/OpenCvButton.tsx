"use client";

import { FileText } from "lucide-react";
import {
  crewCvApiPath,
  crewCvPath,
  crewCvPricingPath,
  crewCvSignupPath,
  noteCvOpenedHere,
} from "../lib/crewCvClient";
import { useMemberData } from "../lib/memberApi";
import { useSignedInUser } from "../lib/signedInUser";
import { useLanguage } from "./LanguageProvider";
import { ButtonLink } from "./ui/Button";
import { deeper } from "./ui/PageMotion";

/**
 * Whether this account may open the CV of somebody. "unknown" also when
 * BlueDeck cannot be reached: the CV itself asks again and says so.
 */
export function useCrewCvAccess(crewId: string) {
  const user = useSignedInUser();
  const { data, error } = useMemberData<{ access: "allowed" }>(
    user && crewId ? crewCvApiPath(crewId, "access") : null,
    { freshSeconds: 60 },
  );
  if (user === "") return "signup";
  if (data) return "allowed";
  return error?.code === "pricing" ? "pricing" : "unknown";
}

/**
 * Leads to the CV, or to where somebody gets access to it. Only the server
 * decides who sees one.
 */
export function OpenCvButton({ crewId }: { crewId: string }) {
  const { language } = useLanguage();
  const access = useCrewCvAccess(crewId);
  return (
    <ButtonLink
      tone="primary"
      icon={FileText}
      href={
        access === "signup"
          ? crewCvSignupPath(crewId)
          : access === "pricing"
            ? crewCvPricingPath
            : crewCvPath(crewId)
      }
      transitionTypes={deeper}
      onClick={() => noteCvOpenedHere(crewId)}
    >
      {language === "tr" ? "CV’yi aç" : "Open CV"}
    </ButtonLink>
  );
}
