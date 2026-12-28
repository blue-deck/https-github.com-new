import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountOverview } from "./accountOverview";
import { openAccount } from "./accountServer";
import { loadCandidateExperienceRows } from "./crewCandidateDataServer";
import { parseCrewDiscoverySettings } from "./crewDiscovery";
import {
  calculateCrewProfileCompletion,
  isPremiumCrewProfile,
} from "./crewProfileCompletion";
import { loadDeckSummary, loadOwnInvitations } from "./crewWorkspaceServer";
import {
  canManageYachts,
  canUseCrewWorkspace,
} from "./marketplaceCapabilities";
import { isRunningApplication } from "./myJobApplications";
import { listOwnJobApplications } from "./myJobApplicationsServer";
import { noteFailure } from "./siteErrorsServer";
import { loadTeam } from "./teamServer";

const completionColumns =
  "profile_photo_url,full_name,current_position,current_positions,date_of_birth,nationality,gender,height_cm,weight_kg,smoker,visible_tattoos,phone,email,location,bio,languages,personal_skills,personal_characteristics,seeking_positions,work_preferences,notes";

/** Everything the dashboard says about the areas of an account. */
export async function loadAccountOverview(
  service: SupabaseClient,
  userId: string,
): Promise<AccountOverview> {
  const { role, profileId } = await openAccount(service, userId);
  const works = canUseCrewWorkspace(role) && Boolean(profileId);
  const manages = canManageYachts(role);
  const [
    invitations,
    deck,
    profile,
    photos,
    applications,
    team,
    yachts,
    jobPosts,
  ] = await Promise.all([
    part("invitations", works, () => loadOwnInvitations(service, userId)),
    part("deck", works, () => loadDeckSummary(service, profileId)),
    part("profile", works, () => loadProfile(service, profileId)),
    part("photos", works, () => countPhotos(service, profileId)),
    part("applications", works, () => countApplications(service, userId)),
    part("team", works, async () => {
      const { incomingInvites, members } = await loadTeam(service, userId);
      return {
        requests: incomingInvites,
        names: members.map((person) => person.fullName),
      };
    }),
    part("yachts", manages, () => loadYachtNames(service, userId)),
    part("job_posts", manages, () => countJobPosts(service, userId)),
  ]);
  return {
    invitations,
    deck,
    profile,
    photos,
    applications,
    team,
    yachts,
    jobPosts,
  };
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

async function loadProfile(service: SupabaseClient, profileId: string) {
  const [profile, experiences] = await Promise.all([
    service
      .from("crew_profiles")
      .select(completionColumns)
      .eq("id", profileId)
      .single(),
    loadCandidateExperienceRows(service, [profileId]),
  ]);
  if (profile.error) throw profile.error;
  if (experiences.error) throw experiences.error;
  const completion = calculateCrewProfileCompletion({
    profile: profile.data,
    experiences: experiences.rows,
  });
  return {
    completion,
    complete: isPremiumCrewProfile(completion),
    availability: parseCrewDiscoverySettings(profile.data.notes)
      .availabilityStatus,
  };
}

async function countPhotos(service: SupabaseClient, profileId: string) {
  const { count, error } = await service
    .from("crew_portfolio_photos")
    .select("id", { count: "exact", head: true })
    .eq("crew_profile_id", profileId);
  if (error) throw error;
  return count || 0;
}

async function countApplications(service: SupabaseClient, userId: string) {
  const own = await listOwnJobApplications(service, userId);
  if (!own.ok) throw new Error(own.error);
  return own.applications.filter(isRunningApplication).length;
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

async function countJobPosts(service: SupabaseClient, userId: string) {
  const [online, applications] = await Promise.all([
    service
      .from("job_posts")
      .select("id", { count: "exact", head: true })
      .eq("created_by", userId)
      .eq("status", "published")
      .gt("closes_at", new Date().toISOString()),
    service.rpc("bluedeck_job_application_counts", { p_actor_user_id: userId }),
  ]);
  if (online.error) throw online.error;
  if (applications.error) throw applications.error;
  const counts: Array<{ new_application_count?: unknown }> =
    applications.data || [];
  return {
    online: online.count || 0,
    fresh: counts.reduce(
      (sum, post) => sum + (Number(post.new_application_count) || 0),
      0,
    ),
  };
}
