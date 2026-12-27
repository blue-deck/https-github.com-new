"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import {
  crewCvPricingPath,
  crewCvSignupPath,
  crewPortalPath,
} from "../lib/crewCvClient";
import { crewCvAuthorization, requestCrewCv } from "../crew/useCrewCvAccess";

type PortalAccess = "checking" | "signup" | "pricing" | "allowed";

// Open Crew Portal / CV: visitors go to account creation, signed-in members
// without access go to /pricing, and permitted viewers open the portal. The
// server enforces the same rule on the portal itself.
export function CrewPortalAccessLink({
  publicCrewId,
  returnCrewId,
  className,
  children,
}: {
  publicCrewId: string;
  returnCrewId: string;
  className: string;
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

  const href =
    access === "signup"
      ? crewCvSignupPath(returnCrewId)
      : access === "pricing"
        ? crewCvPricingPath
        : crewPortalPath(publicCrewId);
  const opensPortal = access === "allowed" || access === "checking";

  return (
    <a
      href={href}
      target={opensPortal ? "_blank" : undefined}
      rel={opensPortal ? "noreferrer" : undefined}
      className={className}
      data-crew-portal-access={access}
    >
      {children}
      {opensPortal ? <ExternalLink className="h-4 w-4" aria-hidden /> : null}
    </a>
  );
}
