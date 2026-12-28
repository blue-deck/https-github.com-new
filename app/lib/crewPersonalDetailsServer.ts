import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isPlatformAdmin } from "./employerAccess";
import { loadOrEnsureMarketplaceEntitlement } from "./marketplaceEntitlementsServer";
import { noteFailure } from "./siteErrorsServer";

export type CrewPersonalDetailsAccess = "allowed" | "denied" | "unavailable";

/**
 * Gender, marital status, height, weight, smoking and tattoos help an employer
 * who is hiring and nobody else, so captain, owner and management accounts
 * (and the platform administrator) may read or filter by them.
 */
export async function crewPersonalDetailsAccess(
  service: SupabaseClient,
  user: User,
): Promise<CrewPersonalDetailsAccess> {
  if (
    isPlatformAdmin(
      (user.app_metadata || null) as Record<string, unknown> | null,
    )
  ) {
    return "allowed";
  }

  const result = await loadOrEnsureMarketplaceEntitlement(service, user.id);
  if (!result.ok) {
    noteFailure("crew-personal-details", "role_lookup_failed", result.error);
    return "unavailable";
  }
  return result.entitlement?.canPostJobs ? "allowed" : "denied";
}
