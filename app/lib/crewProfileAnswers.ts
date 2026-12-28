import "server-only";

import { authenticateCrewMember, type CrewMember } from "./crewMemberServer";
import { loadCrewProfile } from "./crewProfileServer";
import { apiFailure, refusedWordsFailure } from "./memberRequestServer";
import { privateNextResponse } from "./privateApiResponse";
import { hasRefusedWords } from "./refusedWords";
import { noteFailure } from "./siteErrorsServer";

/** The signed-in member whose profile this is, or the answer to send. */
export function authenticateProfileOwner(request: Request) {
  return authenticateCrewMember(request, {
    area: "crew-profile",
    crewOnly: "Only crew and captain accounts have a crew profile.",
    notLoaded: "Your profile could not be loaded.",
  });
}

/**
 * After every change the page gets the whole profile. When it cannot be loaded
 * the change was made all the same: the page then asks for it once more.
 */
export async function answerWithProfile({ service, profile }: CrewMember) {
  return privateNextResponse.json({
    ok: true,
    profile: await loadCrewProfile(service, profile.id).catch((error) => {
      logProfileFailure("profile_not_loaded", error);
      return null;
    }),
  });
}

/** The page checks everything by the same rules before it sends it. */
export function fieldsNotValid() {
  return apiFailure("Please check what you entered.", 400, "invalid_fields");
}

export function profileNotSaved(event: string, error: unknown) {
  const { code, message } = error as { code?: string; message?: string };
  if (hasRefusedWords({ code })) return refusedWordsFailure();
  if (code === "23514" && message?.includes("limit reached")) {
    return apiFailure(
      "This part of your profile is full. Delete something you no longer need first.",
      409,
      "full",
    );
  }
  logProfileFailure(event, error);
  return apiFailure("Your profile could not be saved. Please try again.", 500);
}

export function logProfileFailure(event: string, error: unknown) {
  noteFailure("crew-profile", event, error);
}
