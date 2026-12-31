import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import {
  apiFailure,
  memberRateLimit,
} from "../../../../lib/memberRequestServer";
import { readPhotoFile } from "../../../../lib/photoFileServer";
import { photoFileLimit } from "../../../../lib/photoFiles";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { readLimitedForm } from "../../../../lib/requestBodyServer";
import {
  authenticateYachtMember,
  logYachtFailure,
  recordFailure,
} from "../../../../lib/yachtAccessServer";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const bucket = "yacht-records";

/**
 * Adds one photo to a record of the yacht. The page makes its id: sent once
 * more after a lost answer it stays one photo.
 */
export async function POST(request: Request, context: RouteContext) {
  const member = await authenticateYachtMember(
    request,
    (await context.params).id,
  );
  if ("response" in member) return member.response;
  const { service, user, yacht } = member;

  const limited = memberRateLimit(`record-photo:${user.id}`, 120, 600_000);
  if (limited) return limited;
  const read = await readLimitedForm(request, photoFileLimit + 16 * 1024);
  if (!read.ok) {
    return read.error === "too-large"
      ? apiFailure("The photo must be 4 MB or smaller.", 413, "photo_too_large")
      : apiFailure("The request is not valid.", 400, "invalid_request");
  }
  const id = read.form.get("id");
  // A page from before other records had photos only names the work.
  const recordId = read.form.get("recordId") || read.form.get("workId");
  const file = read.form.get("photo");
  if (
    typeof id !== "string" ||
    !isCanonicalUuid(id) ||
    typeof recordId !== "string" ||
    !isCanonicalUuid(recordId) ||
    !(file instanceof File)
  ) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  const photo = await readPhotoFile(file);
  if ("error" in photo)
    return apiFailure(photo.error, photo.status, photo.code);

  const path = `${yacht.id}/${id}.webp`;
  const upload = await service.storage
    .from(bucket)
    .upload(path, photo.picture, {
      contentType: "image/webp",
      upsert: false,
      cacheControl: "3600",
    });
  // The file of an earlier attempt whose answer was lost.
  const isThere = isDuplicate(upload.error);
  if (upload.error && !isThere) {
    logYachtFailure("record_photo_upload_failed", upload.error, yacht.id);
    return apiFailure(
      "The photo could not be uploaded. Please try again.",
      502,
      "photo_upload_failed",
    );
  }

  const { data, error } = await service.rpc("bluedeck_attach_photo", {
    p_user_id: user.id,
    p_yacht_id: yacht.id,
    p_id: id,
    p_kind: read.form.get("kind") || "work",
    p_record_id: recordId,
    p_stage: read.form.get("stage") === "after" ? "after" : "before",
  });
  if (error || data?.ok !== true) {
    if (error) logYachtFailure("record_photo_not_added", error, yacht.id);
    if (!isThere) {
      const removed = await service.storage.from(bucket).remove([path]);
      if (removed.error) {
        logYachtFailure("record_photo_left", removed.error, yacht.id);
      }
    }
    return error
      ? apiFailure("The photo could not be saved. Please try again.", 500)
      : recordFailure(data?.reason);
  }
  return privateNextResponse.json({ ok: true }, { status: 201 });
}

function isDuplicate(error: unknown) {
  const { statusCode, message } = Object(error) as Record<string, unknown>;
  return (
    String(statusCode) === "409" ||
    /already exists/i.test(String(message || ""))
  );
}
