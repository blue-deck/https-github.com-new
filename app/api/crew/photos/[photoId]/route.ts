import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import {
  crewPhotoChanges,
  profilePhotoLimit,
} from "../../../../lib/crewPhotos";
import {
  authenticatePhotoOwner,
  logPhotoFailure,
  removeCrewPhotoFile,
} from "../../../../lib/crewPhotosServer";
import {
  apiFailure,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";

type RouteContext = { params: Promise<{ photoId: string }> };

/** Puts a photo on the public profile, takes it off, or makes it the first. */
export async function PATCH(request: Request, context: RouteContext) {
  const target = await findPhoto(request, context);
  if ("response" in target) return target.response;

  const body = await readMemberJson(request, 1024);
  if ("response" in body) return body.response;
  const change = crewPhotoChanges.find((known) => known === body.value.change);
  if (!change) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }

  const { data, error } = await target.service.rpc(
    "bluedeck_arrange_crew_photo",
    { p_user_id: target.user.id, p_photo_id: target.photoId, p_change: change },
  );
  if (error) {
    logPhotoFailure("photo_not_arranged", error);
    return apiFailure("The photo could not be changed. Please try again.", 500);
  }
  if (data?.ok) return privateNextResponse.json({ ok: true });
  return data?.reason === "full"
    ? apiFailure(
        `Your profile shows ${profilePhotoLimit} photos already. Take one off first.`,
        409,
        "profile_full",
      )
    : photoNotFound();
}

export async function DELETE(request: Request, context: RouteContext) {
  const target = await findPhoto(request, context);
  if ("response" in target) return target.response;
  const { service, profile, user, photoId } = target;

  const { data, error } = await service
    .from("crew_portfolio_photos")
    .delete()
    .eq("id", photoId)
    .eq("crew_profile_id", profile.id)
    .select("image_url")
    .maybeSingle();
  if (error) {
    logPhotoFailure("photo_not_deleted", error);
    return apiFailure("The photo could not be deleted. Please try again.", 500);
  }
  if (!data) return photoNotFound();
  await removeCrewPhotoFile(service, data.image_url, [profile.id, user.id]);
  return privateNextResponse.json({ ok: true });
}

async function findPhoto(request: Request, context: RouteContext) {
  const owner = await authenticatePhotoOwner(request);
  if ("response" in owner) return owner;
  const photoId = (await context.params).photoId.trim().toLowerCase();
  return isCanonicalUuid(photoId)
    ? { ...owner, photoId }
    : { response: photoNotFound() };
}

function photoNotFound() {
  return apiFailure("This photo no longer exists.", 404, "photo_not_found");
}
