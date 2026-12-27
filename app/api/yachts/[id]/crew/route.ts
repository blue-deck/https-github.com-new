import { apiFailure } from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import {
  loadInvitationAccess,
  loadYachtCrew,
  loadYachtInvitations,
} from "../../../../lib/yachtCrewServer";
import type { YachtCrewOverview } from "../../../../lib/yachtCrew";
import {
  authenticateYachtOwner,
  logYachtFailure,
} from "../../../../lib/yachtOwnerServer";

type RouteContext = { params: Promise<{ id: string }> };

/** Everybody on board and every invitation that still needs the captain. */
export async function GET(request: Request, context: RouteContext) {
  const owner = await authenticateYachtOwner(
    request,
    (await context.params).id,
  );
  if ("response" in owner) return owner.response;
  const { service, yacht } = owner;

  try {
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
