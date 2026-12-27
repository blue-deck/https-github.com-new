import { isOutOfReach } from "../../../../lib/blockedPeopleServer";
import {
  loadCrewCvContext,
  loadEligiblePublicCrewContext,
} from "../../../../lib/findCrewData";
import { apiFailure } from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { savedCrewMember } from "../../../../lib/savedCrewServer";
import {
  removeFromList,
  savedListFailure,
  saveToList,
} from "../../../../lib/savedListsServer";

type RouteContext = { params: Promise<{ crewId: string }> };

/** Saves a crew member of the directory for later. */
export async function PUT(request: Request, context: RouteContext) {
  return changeSavedCrew(request, context, true);
}

export async function DELETE(request: Request, context: RouteContext) {
  return changeSavedCrew(request, context, false);
}

async function changeSavedCrew(
  request: Request,
  context: RouteContext,
  saved: boolean,
) {
  const member = await savedCrewMember(request, "change", 120);
  if ("response" in member) return member.response;

  try {
    const { crewId } = await context.params;
    // Someone who left the directory can still be taken off the list.
    const crew = saved
      ? await loadEligiblePublicCrewContext(crewId)
      : await loadCrewCvContext(crewId);
    if (!crew?.profile.id) {
      return saved
        ? crewNotFound()
        : privateNextResponse.json({ ok: true, saved });
    }
    if (
      saved &&
      (await isOutOfReach(member.service, member.user.id, crew.account.id))
    ) {
      return crewNotFound();
    }
    const failure = saved
      ? await saveToList(
          member.service,
          "crew",
          member.user.id,
          crew.profile.id,
        )
      : await removeFromList(
          member.service,
          "crew",
          member.user.id,
          crew.profile.id,
        );
    return failure || privateNextResponse.json({ ok: true, saved });
  } catch (error) {
    return savedListFailure("save_failed", error);
  }
}

function crewNotFound() {
  return apiFailure("Crew profile not found.", 404);
}
