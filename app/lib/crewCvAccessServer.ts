import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isOutOfReach } from "./blockedPeopleServer";
import { isPlatformAdmin } from "./employerAccess";

export type CrewCvSubject = {
  profileId: string;
  userId: string;
};

export type CrewCvAccessBasis = "owner" | "administrator" | "job_application";

export type CrewCvAccess =
  | { allowed: true; basis: CrewCvAccessBasis }
  | { allowed: false; action: "signup" | "pricing" | "unavailable" };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const applicationLookupLimit = 500;

/**
 * The single decision for opening a full Crew Portal / CV (/crew/ID and
 * /crew/ID/gallery, their API and their CV-only media).
 *
 * - No verified session: the visitor is sent to create an account.
 * - The crew member always sees their own portal and CV.
 * - A platform administrator (app_metadata.bluedeck_admin) always has access.
 * - An employer keeps access to a candidate who applied to one of the
 *   employer's own job posts, while that application is not withdrawn and
 *   neither has blocked the other.
 * - Every other signed-in member is sent to /pricing.
 *
 * A future paid membership belongs here as one more allowed condition, just
 * before the final pricing result. Lookup failures fail closed.
 */
export async function canViewCrewCv({
  serviceClient,
  viewer,
  crew,
}: {
  serviceClient: SupabaseClient;
  viewer: User | null;
  crew: CrewCvSubject;
}): Promise<CrewCvAccess> {
  if (!viewer || !uuidPattern.test(viewer.id)) {
    return { allowed: false, action: "signup" };
  }
  if (!uuidPattern.test(crew.profileId) || !uuidPattern.test(crew.userId)) {
    return { allowed: false, action: "unavailable" };
  }

  const viewerId = viewer.id.toLowerCase();
  if (viewerId === crew.userId.toLowerCase()) {
    return { allowed: true, basis: "owner" };
  }

  const administrator = await viewerIsPlatformAdministrator(serviceClient, viewerId);
  if (administrator === null) return { allowed: false, action: "unavailable" };
  if (administrator) return { allowed: true, basis: "administrator" };

  const applicant = await crewAppliedToViewerJobPost(serviceClient, viewerId, crew);
  if (applicant === null) return { allowed: false, action: "unavailable" };
  if (applicant) {
    const apart = await blockStandsBetween(serviceClient, viewerId, crew);
    if (apart === null) return { allowed: false, action: "unavailable" };
    if (!apart) return { allowed: true, basis: "job_application" };
  }

  return { allowed: false, action: "pricing" };
}

// Bases that may receive the crew member's date of birth. Anything not listed
// here, including job_application and any future basis such as a paid
// membership, receives the CV without it.
const dateOfBirthBases: ReadonlySet<CrewCvAccessBasis> = new Set([
  "owner",
  "administrator",
]);

export function crewCvReleasesDateOfBirth(access: CrewCvAccess) {
  return access.allowed === true && dateOfBirthBases.has(access.basis);
}

async function viewerIsPlatformAdministrator(
  serviceClient: SupabaseClient,
  viewerId: string,
) {
  try {
    // Read the account fresh: a role removed after the token was issued must
    // not keep opening CVs until the token expires.
    const response = await serviceClient.auth.admin.getUserById(viewerId);
    if (response.error) {
      logCrewCvAccessError("administrator_lookup_failed", response.error);
      return null;
    }
    return isPlatformAdmin(
      (response.data.user?.app_metadata || null) as Record<string, unknown> | null,
    );
  } catch (error) {
    logCrewCvAccessError("administrator_lookup_failed", error);
    return null;
  }
}

async function blockStandsBetween(
  serviceClient: SupabaseClient,
  viewerId: string,
  crew: CrewCvSubject,
) {
  try {
    return await isOutOfReach(serviceClient, viewerId, crew.userId);
  } catch (error) {
    logCrewCvAccessError("block_lookup_failed", error);
    return null;
  }
}

async function crewAppliedToViewerJobPost(
  serviceClient: SupabaseClient,
  viewerId: string,
  crew: CrewCvSubject,
) {
  try {
    const [primaryResponse, teamResponse] = await Promise.all([
      serviceClient
        .from("job_applications")
        .select("id,job_post_id")
        .eq("applicant_user_id", crew.userId)
        .neq("status", "withdrawn")
        .limit(applicationLookupLimit),
      serviceClient
        .from("job_application_team_members")
        .select("application_id,job_post_id")
        .eq("member_user_id", crew.userId)
        .limit(applicationLookupLimit),
    ]);
    if (primaryResponse.error || teamResponse.error) {
      logCrewCvAccessError(
        "application_lookup_failed",
        primaryResponse.error || teamResponse.error,
      );
      return null;
    }

    const jobPostIds = new Set<string>();
    const knownApplicationIds = new Set<string>();
    for (const row of rows(primaryResponse.data)) {
      const applicationId = uuid(row.id);
      const jobPostId = uuid(row.job_post_id);
      if (!applicationId || !jobPostId) continue;
      knownApplicationIds.add(applicationId);
      jobPostIds.add(jobPostId);
    }

    // Team/Couple partners are listed through team member rows. Their access
    // follows the parent application, so a withdrawn parent grants nothing.
    const teamApplicationIds = Array.from(
      new Set(
        rows(teamResponse.data)
          .map((row) => uuid(row.application_id))
          .filter((id) => id && !knownApplicationIds.has(id)),
      ),
    );
    if (teamApplicationIds.length > 0) {
      const teamApplications = await serviceClient
        .from("job_applications")
        .select("id,job_post_id")
        .in("id", teamApplicationIds)
        .neq("status", "withdrawn")
        .limit(applicationLookupLimit);
      if (teamApplications.error) {
        logCrewCvAccessError("application_lookup_failed", teamApplications.error);
        return null;
      }
      for (const row of rows(teamApplications.data)) {
        const jobPostId = uuid(row.job_post_id);
        if (jobPostId) jobPostIds.add(jobPostId);
      }
    }

    if (jobPostIds.size === 0) return false;

    const ownPosts = await serviceClient
      .from("job_posts")
      .select("id")
      .in("id", Array.from(jobPostIds))
      .eq("created_by", viewerId)
      .limit(jobPostIds.size);
    if (ownPosts.error) {
      logCrewCvAccessError("job_post_lookup_failed", ownPosts.error);
      return null;
    }
    const ownPostId = rows(ownPosts.data).map((row) => uuid(row.id)).find(Boolean);
    if (!ownPostId) return false;

    // Same authority the hiring workspace uses to list these applications.
    const authority = await serviceClient.rpc("bluedeck_can_manage_job", {
      p_actor_user_id: viewerId,
      p_job_post_id: ownPostId,
    });
    if (authority.error) {
      logCrewCvAccessError("hiring_authority_lookup_failed", authority.error);
      return null;
    }
    return authority.data === true;
  } catch (error) {
    logCrewCvAccessError("application_lookup_failed", error);
    return null;
  }
}

function rows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(
        (row): row is Record<string, unknown> =>
          Boolean(row) && typeof row === "object" && !Array.isArray(row),
      )
    : [];
}

function uuid(value: unknown) {
  return typeof value === "string" && uuidPattern.test(value.trim())
    ? value.trim().toLowerCase()
    : "";
}

function logCrewCvAccessError(event: string, error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : error && typeof error === "object" && "message" in error
        ? String((error as { message?: unknown }).message)
        : "Unknown error";
  console.error("[crew-cv-access]", { event, message: message.slice(0, 240) });
}
