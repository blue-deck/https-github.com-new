import { after } from "next/server";
import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import type { CrewMember } from "../../../../../lib/crewMemberServer";
import { removeCrewPhotoFile } from "../../../../../lib/crewPhotosServer";
import { crewPortfolioBucket } from "../../../../../lib/crewPortfolioStorage";
import type { CrewExperienceEntry } from "../../../../../lib/crewProfile";
import {
  answerWithProfile,
  authenticateProfileOwner,
  fieldsNotValid,
  logProfileFailure,
  profileNotSaved,
} from "../../../../../lib/crewProfileAnswers";
import { checkCrewExperience } from "../../../../../lib/crewProfileRequest";
import { saveCrewExperience } from "../../../../../lib/crewProfileServer";
import { apiFailure } from "../../../../../lib/memberRequestServer";
import { photoFileLimit } from "../../../../../lib/photoFiles";
import { readPhotoFile } from "../../../../../lib/photoFileServer";
import { readLimitedForm } from "../../../../../lib/requestBodyServer";

type RouteContext = { params: Promise<{ experienceId: string }> };

/**
 * Adds an experience or changes it. The page chooses the id: a form that is
 * sent once more after a lost answer does not make a second experience.
 */
export async function PUT(request: Request, context: RouteContext) {
  const target = await findExperience(request, context);
  if ("response" in target) return target.response;
  const { service, user, profile, experienceId } = target;

  const body = await readLimitedForm(request, photoFileLimit + 32 * 1024);
  if (!body.ok) {
    return body.error === "too-large"
      ? apiFailure("The photo must be 4 MB or smaller.", 413, "photo_too_large")
      : apiFailure("The request is not valid.", 400, "invalid_request");
  }
  const { values, problems } = checkCrewExperience(
    readEntry(body.form.get("experience")),
  );
  if (problems.length) return fieldsNotValid();

  const file = body.form.get("photo");
  const photo = file instanceof File ? await readPhotoFile(file) : null;
  if (photo && "error" in photo) {
    return apiFailure(photo.error, photo.status, photo.code);
  }
  let path: string | null | undefined;
  if (photo) {
    path = `${profile.id}/experience-${crypto.randomUUID()}.webp`;
    const { error } = await service.storage
      .from(crewPortfolioBucket)
      .upload(path, photo.picture, { contentType: "image/webp" });
    if (error) {
      logProfileFailure("experience_photo_not_stored", error);
      return apiFailure(
        "The photo could not be uploaded. Please try again.",
        502,
        "photo_upload_failed",
      );
    }
  } else if (body.form.get("removePhoto") === "true") {
    path = null;
  }

  try {
    const saved = await saveCrewExperience(
      service,
      user.id,
      experienceId,
      values as CrewExperienceEntry,
      path,
    );
    removeUnusedPhoto(target, saved ? saved.replacedPhoto : path);
    if (!saved) return experienceNotFound();
  } catch (error) {
    removeUnusedPhoto(target, path);
    return profileNotSaved("experience_not_saved", error);
  }
  return answerWithProfile(target);
}

/** Deletes an experience with its photo and its references. */
export async function DELETE(request: Request, context: RouteContext) {
  const target = await findExperience(request, context);
  if ("response" in target) return target.response;
  const { service, profile, experienceId } = target;

  const { data, error } = await service
    .from("crew_experiences")
    .delete()
    .eq("id", experienceId)
    .eq("crew_profile_id", profile.id)
    .select("photo_url")
    .maybeSingle();
  if (error) {
    logProfileFailure("experience_not_deleted", error);
    return apiFailure("This could not be deleted. Please try again.", 500);
  }
  if (!data) return experienceNotFound();
  removeUnusedPhoto(target, data.photo_url);
  return answerWithProfile(target);
}

async function findExperience(request: Request, context: RouteContext) {
  const member = await authenticateProfileOwner(request);
  if ("response" in member) return member;
  const id = (await context.params).experienceId.toLowerCase();
  return isCanonicalUuid(id)
    ? { ...member, experienceId: id }
    : { response: experienceNotFound() };
}

/** The form brings the experience as one piece of JSON next to its photo. */
function readEntry(value: unknown): Record<string, unknown> {
  try {
    return JSON.parse(String(value)) || {};
  } catch {
    return {};
  }
}

/** Nobody has to wait for this. */
function removeUnusedPhoto(
  { service, user, profile }: CrewMember,
  path: string | null | undefined,
) {
  if (!path) return;
  after(() => removeCrewPhotoFile(service, path, [profile.id, user.id]));
}

function experienceNotFound() {
  return apiFailure("This experience no longer exists.", 404, "not_found");
}
