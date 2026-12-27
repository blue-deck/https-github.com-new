"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isMarketplaceAccountRole,
  type MarketplaceAccountRole,
} from "./marketplaceCapabilities";
import { supabase } from "./supabase";

export type AccountCapabilities = {
  role: MarketplaceAccountRole;
  position: string;
  /** The own Crew ID, so that pages know the own profile. */
  crewId: string;
  canManageYachts: boolean;
  canPostJobs: boolean;
  canApplyToJobs: boolean;
  canUseCrewWorkspace: boolean;
  /** Height, weight, marital status and similar details in Find Crew. */
  canSeeCrewPersonalDetails: boolean;
  /** True while BlueDeck has taken the own profile out of Find Crew. */
  profileHidden: boolean;
  /** True once this member blocked somebody. Being blocked is not told. */
  blocksPeople: boolean;
};

export async function loadAccountCapabilities(
  client: SupabaseClient = supabase,
): Promise<AccountCapabilities | null> {
  const {
    data: { session },
  } = await client.auth.getSession();

  if (!session?.access_token) return null;

  const response = await fetch("/api/account/capabilities", {
    headers: { Authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
  });
  const value: unknown = await response.json().catch(() => null);

  if (!response.ok || !isAccountCapabilitiesResponse(value)) return null;

  return {
    role: value.role,
    position: value.position,
    crewId: typeof value.crewId === "string" ? value.crewId : "",
    canManageYachts: value.canManageYachts,
    canPostJobs: value.canPostJobs,
    canApplyToJobs: value.canApplyToJobs,
    canUseCrewWorkspace: value.canUseCrewWorkspace,
    canSeeCrewPersonalDetails: value.canSeeCrewPersonalDetails === true,
    profileHidden: value.profileHidden === true,
    blocksPeople: value.blocksPeople === true,
  };
}

function isAccountCapabilitiesResponse(
  value: unknown,
): value is AccountCapabilities & { ok: true } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;

  const candidate = value as Record<string, unknown>;
  return (
    candidate.ok === true &&
    isMarketplaceAccountRole(candidate.role) &&
    typeof candidate.position === "string" &&
    typeof candidate.canManageYachts === "boolean" &&
    typeof candidate.canPostJobs === "boolean" &&
    typeof candidate.canApplyToJobs === "boolean" &&
    typeof candidate.canUseCrewWorkspace === "boolean"
  );
}
