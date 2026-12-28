"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { crewCvApiPath, crewCvPricingPath } from "../../../lib/crewCvClient";
import type { CrewCvDocumentData } from "../../../lib/crewCvFormat";
import { memberApi, type MemberApiError } from "../../../lib/memberApi";
import { useSignedInUser } from "../../../lib/signedInUser";

type Answer = {
  key: string;
  cv?: CrewCvDocumentData;
  problem?: "gone" | "lost";
};

/**
 * The CV of a crew member. Members who may not open it are led to where they
 * get access; visitors never come this far, see PlatformBridge. It is asked
 * for on every visit and never kept on the device.
 */
export function useCrewCv(crewId: string) {
  const router = useRouter();
  const user = useSignedInUser();
  const [attempt, setAttempt] = useState(1);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const key = user ? `${user} ${crewId} ${attempt}` : "";

  useEffect(() => {
    if (!key) return;
    let shown = true;
    memberApi<{ data: CrewCvDocumentData }>(crewCvApiPath(crewId, "cv")).then(
      ({ data }) => {
        if (shown) setAnswer({ key, cv: data });
      },
      ({ code, status }: MemberApiError) => {
        if (!shown) return;
        if (code === "pricing") router.replace(crewCvPricingPath);
        else setAnswer({ key, problem: status === 404 ? "gone" : "lost" });
      },
    );
    return () => {
      shown = false;
    };
  }, [crewId, key, router]);

  const current = answer?.key === key ? answer : null;
  return {
    cv: current?.cv,
    problem: current?.problem,
    retry: () => setAttempt((count) => count + 1),
  };
}
