import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountOverview } from "./accountOverview";
import { worksOnBoard } from "./accountRoles";
import { openAccount } from "./accountServer";
import { loadProfileCompletion } from "./crewProfileServer";
import { countOwnTasks, loadOwnInvitations } from "./crewWorkspaceServer";
import { noteFailure } from "./siteErrorsServer";

/** Everything the dashboard says about the areas of an account. */
export async function loadAccountOverview(
  service: SupabaseClient,
  userId: string,
): Promise<AccountOverview> {
  const { role, profileId, yachts } = await openAccount(service, userId);
  const works = worksOnBoard(role) && Boolean(profileId);
  const [invitations, toDo, profile] = await Promise.all([
    part("invitations", works, () => loadOwnInvitations(service, userId)),
    part("tasks", works, () => countOwnTasks(service, profileId)),
    part("profile", works, async () => {
      const completion = await loadProfileCompletion(service, profileId);
      return { completion: completion.percent, complete: completion.complete };
    }),
  ]);
  return { invitations, toDo, profile, yachts: yachts.map(({ name }) => name) };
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
