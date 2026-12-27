import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  crewPortfolioBucket,
  normalizeCrewPortfolioStoragePath,
  signCrewPortfolioReferences,
} from "./crewPortfolioStorage";
import type { CrewPhotos } from "./crewPhotos";
import { loadOwnCrewProfile, type OwnCrewProfile } from "./crewWorkspaceServer";
import { loadMarketplaceEntitlement } from "./marketplaceEntitlementsServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  type MemberRequest,
} from "./memberRequestServer";
import { resolveSupabaseUrl } from "./supabaseConfig";

type PhotoOwner = MemberRequest & { profile: OwnCrewProfile };

/** The signed-in member whose photos these are, or the answer to send. */
export async function authenticatePhotoOwner(
  request: Request,
): Promise<PhotoOwner | { response: Response }> {
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  const limited = memberRateLimit(
    `crew-photos:${member.user.id}`,
    120,
    600_000,
  );
  if (limited) return { response: limited };

  try {
    const [account, profile] = await Promise.all([
      loadMarketplaceEntitlement(member.service, member.user.id),
      loadOwnCrewProfile(member.service, member.user.id),
    ]);
    if (!account.ok) throw account.error;
    if (!profile || !account.entitlement?.canUseCrewWorkspace) {
      return {
        response: apiFailure(
          "Only crew and captain accounts have a photo gallery.",
          403,
          "crew_only",
        ),
      };
    }
    return { ...member, profile };
  } catch (error) {
    logPhotoFailure("owner_not_loaded", error);
    return {
      response: apiFailure("Your photos could not be loaded.", 500),
    };
  }
}

/** All photos of a member: first the ones on the profile, in their order. */
export async function loadCrewPhotos(
  service: SupabaseClient,
  profile: OwnCrewProfile,
  userId: string,
): Promise<CrewPhotos> {
  const { data, error } = await service
    .from("crew_portfolio_photos")
    .select("id,image_url,show_on_profile")
    .eq("crew_profile_id", profile.id)
    .order("show_on_profile", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .limit(200);
  if (error) throw error;
  const urls = await signCrewPortfolioReferences(
    service,
    data.map((photo) => photo.image_url),
    [profile.id, userId],
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  );
  return {
    profileId: profile.id,
    crewId: profile.crewId,
    photos: data.map((photo, index) => ({
      id: photo.id as string,
      url: urls[index],
      onProfile: photo.show_on_profile === true,
    })),
  };
}

/**
 * Removes the file of a deleted photo, unless something else still shows it: the
 * profile, an experience or an application, which keeps the photos it was sent
 * with.
 */
export async function removeCrewPhotoFile(
  service: SupabaseClient,
  reference: unknown,
  ownerIds: readonly string[],
) {
  const path = normalizeCrewPortfolioStoragePath(
    reference,
    ownerIds,
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  );
  if (!path) return;
  const using = (table: string, column: string) =>
    service.from(table).select("id").eq(column, path).limit(1);
  const [application, ...records] = await Promise.all([
    service.rpc("bluedeck_job_application_media_path_locked", {
      p_storage_path: path,
    }),
    using("crew_profiles", "profile_photo_url"),
    using("crew_experiences", "photo_url"),
    using("crew_portfolio_photos", "image_url"),
  ]);
  const failure = [application, ...records].find(({ error }) => error)?.error;
  if (failure) return logPhotoFailure("file_not_checked", failure);
  if (application.data === true) return;
  if (records.some(({ data }) => data?.length)) return;
  const { error } = await service.storage
    .from(crewPortfolioBucket)
    .remove([path]);
  if (error) logPhotoFailure("file_not_removed", error);
}

export function logPhotoFailure(event: string, error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  console.error("[crew-photos]", {
    event,
    code: typeof code === "string" ? code : undefined,
  });
}
