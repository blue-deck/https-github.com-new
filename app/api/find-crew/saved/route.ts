import { savedCrewMember } from "../../../lib/savedCrewServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { loadSavedCrew, savedListFailure } from "../../../lib/savedListsServer";

/** The crew a captain, owner or management account saved for later. */
export async function GET(request: Request) {
  const member = await savedCrewMember(request, "read", 240);
  if ("response" in member) return member.response;

  try {
    const list = await loadSavedCrew(member.service, member.user.id);
    return privateNextResponse.json({ ok: true, ...list });
  } catch (error) {
    return savedListFailure("load_failed", error);
  }
}
