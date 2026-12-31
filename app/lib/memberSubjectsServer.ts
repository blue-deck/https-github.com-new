import "server-only";

import { isCanonicalUuid } from "./activeBearerClaims";
import { apiFailure } from "./memberRequestServer";
import { subjectKinds } from "./memberSubjects";
import { noteFailure } from "./siteErrorsServer";

/** Whom a request is about, in the words of the database functions. */
export function readMemberSubject({
  kind,
  id,
}: {
  kind?: unknown;
  id?: unknown;
}) {
  const known = subjectKinds.find((value) => value === kind);
  if (!known || !isCanonicalUuid(id)) return null;
  return {
    p_kind: known,
    p_subject_id: id.toLowerCase(),
    p_member_id: null,
  };
}

/** Why the database left everything as it was. */
export function subjectFailure(
  reason: unknown,
  tooMany = "Too many requests. Please wait a moment and try again.",
) {
  switch (reason) {
    case "not_found":
      return apiFailure("This is no longer available.", 404, "not_found");
    case "yourself":
      return apiFailure("This is your own account.", 400, "yourself");
    case "blocked":
      return apiFailure(
        "You blocked this person. Remove the block in Settings first.",
        409,
        "blocked",
      );
    case "unavailable":
      return apiFailure(
        "You cannot write to this person at the moment.",
        409,
        "unavailable",
      );
    case "too_many":
      return apiFailure(tooMany, 429, "too_many");
    default:
      return apiFailure(
        "This could not be completed. Please try again.",
        500,
        "failed",
      );
  }
}

export function invalidRequest() {
  return apiFailure("The request is not valid.", 400, "invalid_request");
}

/** Writes the failure down and answers that it did not work. */
export function memberActionFailed(event: string, error: unknown) {
  noteFailure("members", event, error);
  return apiFailure(
    "This could not be completed. Please try again.",
    500,
    "failed",
  );
}
