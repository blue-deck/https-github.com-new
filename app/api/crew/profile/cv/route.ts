import {
  authenticateProfileOwner,
  logProfileFailure,
} from "../../../../lib/crewProfileAnswers";
import { loadCrewCv } from "../../../../lib/crewProfileServer";
import { apiFailure } from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";

/** The own CV, as it is shown and made into a PDF. */
export async function GET(request: Request) {
  const member = await authenticateProfileOwner(request);
  if ("response" in member) return member.response;

  try {
    const cv = await loadCrewCv(member.service, member.profile.id);
    return privateNextResponse.json({ ok: true, cv });
  } catch (error) {
    logProfileFailure("cv_not_loaded", error);
    return apiFailure("Your CV could not be loaded.", 500);
  }
}
