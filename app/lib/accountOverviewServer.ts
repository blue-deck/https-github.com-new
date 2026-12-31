import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountOverview } from "./accountOverview";
import { canManageYachts, worksOnBoard } from "./accountRoles";
import { openAccount } from "./accountServer";
import { loadProfileCompletion } from "./crewProfileServer";
import { loadDeckSummary, loadOwnInvitations } from "./crewWorkspaceServer";
import { noteFailure } from "./siteErrorsServer";

/** Everything the dashboard says about the areas of an account. */
export async function loadAccountOverview(
  service: SupabaseClient,
  userId: string,
): Promise<AccountOverview> {
  const { role, profileId } = await openAccount(service, userId);
  const works = worksOnBoard(role) && Boolean(profileId);
  const [invitations, deck, profile, yachts] = await Promise.all([
    part("invitations", works, () => loadOwnInvitations(service, userId)),
    part("deck", works, () => loadDeckSummary(service, profileId)),
    part("profile", works, async () => {
      const completion = await loadProfileCompletion(service, profileId);
      return { completion: completion.percent, complete: completion.complete };
    }),
    part("yachts", canManageYachts(role), () =>
      loadYachtNames(service, userId),
    ),
  ]);
  return { invitations, deck, profile, yachts };
}

/** What cannot be read leaves the rest standing. */
async function part<T>(
  name: string,
  wanted: boolean,
  load: () => Promise<T>,
): Promise<T | null> {
  if (!wanted) return null;
  try {
    return await load();
  } catch (error) {
    noteFailure("account-overview", `${name}_not_loaded`, error);
    return null;
  }
}

async function loadYachtNames(service: SupabaseClient, userId: string) {
  const { data, error } = await service
    .from("yachts")
    .select("name")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data.map(({ name }) => (typeof name === "string" ? name.trim() : ""));
}
