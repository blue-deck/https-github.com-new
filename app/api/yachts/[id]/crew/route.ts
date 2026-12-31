import { apiFailure } from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import {
  loadInvitationAccess,
  loadYachtCrew,
  loadYachtInvitations,
} from "../../../../lib/yachtCrewServer";
import type { YachtCrewOverview } from "../../../../lib/yachtCrew";
import {
  authenticateYachtMember,
  logYachtFailure,
} from "../../../../lib/yachtAccessServer";
import { loadYachtPeople } from "../../../../lib/yachtPeopleServer";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Everybody on board. The captain also sees how to reach them, their papers
 * and every invitation that still waits; the crew sees who works here.
 */
export async function GET(request: Request, context: RouteContext) {
  const member = await authenticateYachtMember(
    request,
    (await context.params).id,
  );
  if ("response" in member) return member.response;
  const { service, yacht } = member;

  try {
    if (member.place !== "captain") {
      return privateNextResponse.json({
        ok: true,
        yacht: { id: yacht.id, name: yacht.name || "" },
        isCaptain: false,
        people: await loadYachtPeople(service, yacht),
      });
    }
    const [members, invitationAccess] = await Promise.all([
      loadYachtCrew(service, yacht.id),
      loadInvitationAccess(service, yacht.owner_id),
    ]);
    const invitations = await loadYachtInvitations(
      service,
      yacht.id,
      new Set(members.map((member) => member.crewProfileId)),
    );
    const overview: YachtCrewOverview = {
      yacht: { id: yacht.id, name: yacht.name || "" },
      isCaptain: true,
      members,
      invitations,
      invitationAccess,
    };
    return privateNextResponse.json({ ok: true, ...overview });
  } catch (error) {
    logYachtFailure("crew_load_failed", error, yacht.id);
    return apiFailure("The crew could not be loaded. Please try again.", 500);
  }
}
