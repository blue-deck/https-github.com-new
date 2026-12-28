"use client";

import { FileText } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import {
  crewCvPricingPath,
  crewCvSignupPath,
  crewPortalPath,
} from "../lib/crewCvClient";
import { crewCvAuthorization, requestCrewCv } from "../[lang]/crew/useCrewCvAccess";
import { ButtonLink, ExternalButton, type ButtonTone } from "./ui/Button";

type PortalAccess = "checking" | "signup" | "pricing" | "allowed";

// Open the CV: visitors go to account creation, signed-in members without
// access go to /pricing, and permitted viewers open the CV. The server
// enforces the same rule on the CV itself.
export function CrewPortalAccessLink({
  publicCrewId,
  returnCrewId,
  tone = "primary",
  children,
}: {
  publicCrewId: string;
  returnCrewId: string;
  tone?: ButtonTone;
  children: ReactNode;
}) {
  const [access, setAccess] = useState<PortalAccess>("checking");

  useEffect(() => {
    let active = true;
    void (async () => {
      const authorization = await crewCvAuthorization();
      if (!authorization) {
        if (active) setAccess("signup");
        return;
      }
      const result = await requestCrewCv(publicCrewId, "access", authorization);
      if (!active) return;
      setAccess(
        result.kind === "signup"
          ? "signup"
          : result.kind === "pricing"
            ? "pricing"
            : "allowed",
      );
    })();
    return () => {
      active = false;
    };
  }, [publicCrewId]);

  if (access === "signup" || access === "pricing") {
    return (
      <ButtonLink
        href={
          access === "signup"
            ? crewCvSignupPath(returnCrewId)
            : crewCvPricingPath
        }
        tone={tone}
        icon={FileText}
      >
        {children}
      </ButtonLink>
    );
  }
  return (
    <ExternalButton
      href={crewPortalPath(publicCrewId)}
      tone={tone}
      icon={FileText}
    >
      {children}
    </ExternalButton>
  );
}
