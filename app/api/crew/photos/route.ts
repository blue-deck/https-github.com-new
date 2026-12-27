import {
  authenticatePhotoOwner,
  loadCrewPhotos,
  logPhotoFailure,
} from "../../../lib/crewPhotosServer";
import { apiFailure, readMemberJson } from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const owner = await authenticatePhotoOwner(request);
  if ("response" in owner) return owner.response;

  try {
    return privateNextResponse.json(
      await loadCrewPhotos(owner.service, owner.profile, owner.user.id),
    );
  } catch (error) {
    logPhotoFailure("photos_not_loaded", error);
    return apiFailure("Your photos could not be loaded.", 500);
  }
}

/** Adds a photo whose file the browser has stored already. */
export async function POST(request: Request) {
  const owner = await authenticatePhotoOwner(request);
  if ("response" in owner) return owner.response;

  const body = await readMemberJson(request, 4 * 1024);
  if ("response" in body) return body.response;
  const { data, error } = await owner.service.rpc("bluedeck_add_crew_photo", {
    p_user_id: owner.user.id,
    p_storage_path:
      typeof body.value.path === "string" ? body.value.path.trim() : "",
  });
  // There is a limit for the number of photos.
  if (error?.code === "23514") {
    return apiFailure(
      "Your gallery is full. Delete a photo first.",
      409,
      "gallery_full",
    );
  }
  if (error) {
    logPhotoFailure("photo_not_added", error);
    return apiFailure("The photo could not be saved. Please try again.", 500);
  }
  if (!data?.ok) {
    return apiFailure("Choose the photo again.", 400, "file_missing");
  }
  return privateNextResponse.json({ id: data.id }, { status: 201 });
}
