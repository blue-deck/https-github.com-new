import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  parseTeamCoupleDashboard,
  type TeamCoupleDashboard,
} from "./teamCouple";

/**
 * Whom a member applies for jobs with, and the requests in both directions.
 * Throws with the code 42501 for accounts that do not apply for jobs.
 */
export async function loadTeam(
  service: SupabaseClient,
  userId: string,
): Promise<TeamCoupleDashboard> {
  const { data, error } = await service.rpc("bluedeck_team_couple_dashboard", {
    p_actor_user_id: userId,
  });
  if (error) throw error;
  const team = parseTeamCoupleDashboard(data);
  if (!team) throw new Error("The stored couple or team is not readable.");
  return team;
}
