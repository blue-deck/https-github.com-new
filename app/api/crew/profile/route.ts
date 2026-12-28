import {
  answerWithProfile,
  authenticateProfileOwner,
  fieldsNotValid,
  logProfileFailure,
  profileNotSaved,
} from "../../../lib/crewProfileAnswers";
import { checkCrewProfile } from "../../../lib/crewProfileRequest";
import {
  loadCrewProfile,
  saveCrewProfile,
} from "../../../lib/crewProfileServer";
import { apiFailure, readMemberJson } from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

/** Everything the member wrote about themselves. */
export async function GET(request: Request) {
  const member = await authenticateProfileOwner(request);
  if ("response" in member) return member.response;

  try {
    const profile = await loadCrewProfile(member.service, member.profile.id);
    return privateNextResponse.json({ ok: true, profile });
  } catch (error) {
    logProfileFailure("profile_not_loaded", error);
    return apiFailure("Your profile could not be loaded.", 500);
  }
}

/** Changes the fields that are sent; all others stay as they are. */
export async function PATCH(request: Request) {
  const member = await authenticateProfileOwner(request);
  if ("response" in member) return member.response;

  const body = await readMemberJson(request, 16 * 1024);
  if ("response" in body) return body.response;
  const { values, problems } = checkCrewProfile(body.value);
  if (problems.length) return fieldsNotValid();

  try {
    await saveCrewProfile(member.service, member.user.id, values);
  } catch (error) {
    return profileNotSaved("profile_not_saved", error);
  }
  return answerWithProfile(member);
}
