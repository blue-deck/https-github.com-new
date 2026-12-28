"use client";

import { useAccountAccess } from "../../lib/accountAccess";
import type { MarketplaceAccountRole } from "../../lib/marketplaceCapabilities";

export type JobListingViewer =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "signed-in"; role: MarketplaceAccountRole | null };

export type JobListingAction = {
  detailHref: string;
  href: string;
  intent: "apply" | "signup" | "view";
  label: string;
};

/** Who looks at the job posts. */
export function useJobListingViewer(): JobListingViewer {
  const account = useAccountAccess();
  if (account.status === "checking") return { kind: "loading" };
  if (account.status === "signed-out") return { kind: "signed-out" };
  return { kind: "signed-in", role: account.capabilities?.role ?? null };
}

export function getJobListingAction(
  jobId: string,
  viewer: JobListingViewer,
  language: "en" | "tr",
): JobListingAction {
  const detailHref = `/jobs/${encodeURIComponent(jobId)}`;
  const applyHref = `${detailHref}#apply`;

  if (viewer.kind === "signed-out") {
    return {
      detailHref,
      href: `/signup/crew?next=${encodeURIComponent(applyHref)}`,
      intent: "signup",
      label:
        language === "tr"
          ? "Başvurmak için hesap aç"
          : "Create account to apply",
    };
  }

  if (
    viewer.kind === "signed-in" &&
    (viewer.role === "crew" || viewer.role === "captain")
  ) {
    return {
      detailHref,
      href: applyHref,
      intent: "apply",
      label: language === "tr" ? "Başvur" : "Apply",
    };
  }

  return {
    detailHref,
    href: detailHref,
    intent: "view",
    label: language === "tr" ? "İlanı görüntüle" : "View role",
  };
}
