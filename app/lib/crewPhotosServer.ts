import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  crewPortfolioBucket,
  normalizeCrewPortfolioStoragePath,
} from "./crewPortfolioStorage";
import { authenticateCrewMember } from "./crewMemberServer";
import type { CrewPhotos } from "./crewPhotos";
import type { OwnCrewProfile } from "./crewWorkspaceServer";
import { crewPhotoLink } from "./photoLinksServer";
import { noteFailure } from "./siteErrorsServer";
import { resolveSupabaseUrl } from "./supabaseConfig";

/** The signed-in member whose photos these are, or the answer to send. */
export function authenticatePhotoOwner(request: Request) {
  return authenticateCrewMember(request, {
    area: "crew-photos",
    crewOnly: "Only crew and captain accounts have a photo gallery.",
    notLoaded: "Your photos could not be loaded.",
  });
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
  return {
    profileId: profile.id,
    crewId: profile.crewId,
    photos: data.map((photo) => ({
      id: photo.id as string,
      url: crewPhotoLink(photo.image_url, [profile.id, userId]),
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
  const used = await service.rpc("bluedeck_crew_photo_is_used", {
    p_name: path,
  });
  if (used.error) return logPhotoFailure("file_not_checked", used.error);
  // Only a clear no takes a file away; the nightly job finds what is left.
  if (used.data !== false) return;
  const { error } = await service.storage
    .from(crewPortfolioBucket)
    .remove([path]);
  if (error) logPhotoFailure("file_not_removed", error);
}

export function logPhotoFailure(event: string, error: unknown) {
  noteFailure("crew-photos", event, error);
}
