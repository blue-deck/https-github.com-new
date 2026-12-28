import { after } from "next/server";
import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import type { CrewCertificateEntry } from "../../../../../lib/crewProfile";
import type { CrewMember } from "../../../../../lib/crewMemberServer";
import { crewDocumentFileExists } from "../../../../../lib/crewDocumentStorage";
import {
  answerWithProfile,
  authenticateProfileOwner,
  fieldsNotValid,
  logProfileFailure,
  profileNotSaved,
} from "../../../../../lib/crewProfileAnswers";
import { checkCertificate } from "../../../../../lib/crewProfileRequest";
import { certificateRow } from "../../../../../lib/crewProfileServer";
import {
  apiFailure,
  readMemberJson,
} from "../../../../../lib/memberRequestServer";
import { drainStorageDeletions } from "../../../../../lib/storageDeletionServer";

type RouteContext = { params: Promise<{ certificateId: string }> };

/**
 * Adds a paper or changes it. `file` is the path of a file that has just been
 * stored, or null to take the file away; without it the file stays. The page
 * chooses the id: a form that is sent twice makes one paper.
 */
export async function PUT(request: Request, context: RouteContext) {
  const target = await findCertificate(request, context);
  if ("response" in target) return target.response;
  const { service, profile, certificateId } = target;

  const body = await readMemberJson(request, 8 * 1024);
  if ("response" in body) return body.response;
  const { file, ...entry } = body.value;
  const { values, problems } = checkCertificate(entry);
  if (problems.length) return fieldsNotValid();

  try {
    if (file && !(await crewDocumentFileExists(service, profile.id, file))) {
      return apiFailure("Choose the file again.", 400, "file_missing");
    }
    const row = {
      ...certificateRow(values as CrewCertificateEntry),
      ...(file === undefined ? {} : { file_url: file }),
    };
    const changed = await service
      .from("crew_documents")
      .update(row)
      .eq("id", certificateId)
      .eq("crew_profile_id", profile.id)
      .select("id");
    if (changed.error) throw changed.error;
    if (!changed.data.length) {
      const { error } = await service
        .from("crew_documents")
        .insert({ ...row, id: certificateId, crew_profile_id: profile.id });
      // Somebody else has a paper with this id.
      if (error?.code === "23505") return certificateNotFound();
      if (error) throw error;
    }
  } catch (error) {
    return profileNotSaved("certificate_not_saved", error);
  }
  if (file !== undefined) removeOldFiles(target);
  return answerWithProfile(target);
}

export async function DELETE(request: Request, context: RouteContext) {
  const target = await findCertificate(request, context);
  if ("response" in target) return target.response;
  const { service, profile, certificateId } = target;

  const { data, error } = await service
    .from("crew_documents")
    .delete()
    .eq("id", certificateId)
    .eq("crew_profile_id", profile.id)
    .select("id");
  if (error) {
    logProfileFailure("certificate_not_deleted", error);
    return apiFailure("This could not be deleted. Please try again.", 500);
  }
  if (!data.length) return certificateNotFound();
  removeOldFiles(target);
  return answerWithProfile(target);
}

async function findCertificate(request: Request, context: RouteContext) {
  const member = await authenticateProfileOwner(request);
  if ("response" in member) return member;
  const id = (await context.params).certificateId.toLowerCase();
  return isCanonicalUuid(id)
    ? { ...member, certificateId: id }
    : { response: certificateNotFound() };
}

/** The database has queued the file whose record was changed or deleted. */
function removeOldFiles({ service }: CrewMember) {
  after(async () => {
    try {
      await drainStorageDeletions(service, Date.now() + 15_000);
    } catch (error) {
      logProfileFailure("certificate_file_pending", error);
    }
  });
}

function certificateNotFound() {
  return apiFailure("This document no longer exists.", 404, "not_found");
}
