import { after } from "next/server";
import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import {
  apiFailure,
  memberRateLimit,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";
import { drainStorageDeletions } from "../../../../../lib/storageDeletionServer";
import {
  authenticateYachtMember,
  logYachtFailure,
} from "../../../../../lib/yachtAccessServer";

type RouteContext = { params: Promise<{ id: string; photoId: string }> };

/** Deletes a photo of a record: the captain, or whoever added it. */
export async function DELETE(request: Request, context: RouteContext) {
  const params = await context.params;
  const member = await authenticateYachtMember(request, params.id);
  if ("response" in member) return member.response;
  const { service, user, yacht } = member;

  const photoId = params.photoId.trim().toLowerCase();
  const gone = () =>
    apiFailure("This photo no longer exists.", 404, "photo_not_found");
  if (!isCanonicalUuid(photoId)) return gone();
  const limited = memberRateLimit(`record-photo:${user.id}`, 120, 600_000);
  if (limited) return limited;

  const { data, error } = await service.rpc("bluedeck_delete_record_photo", {
    p_user_id: user.id,
    p_id: photoId,
  });
  if (error) {
    logYachtFailure("record_photo_not_deleted", error, yacht.id);
    return apiFailure("This could not be deleted. Please try again.", 500);
  }
  if (data?.ok !== true) {
    return data?.reason === "not_allowed"
      ? apiFailure(
          "Only the captain or whoever added this photo can delete it.",
          403,
          "not_allowed",
        )
      : gone();
  }
  after(async () => {
    try {
      await drainStorageDeletions(service, Date.now() + 15_000);
    } catch (drainError) {
      logYachtFailure("record_photo_pending", drainError, yacht.id);
    }
  });
  return privateNextResponse.json({ ok: true });
}
