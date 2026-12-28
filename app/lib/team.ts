import { overviewAddress } from "./accountOverview";
import { memberApi, refreshMemberData } from "./memberApi";
import type { TeamCouplePerson, TeamCoupleRemoveAction } from "./teamCouple";

export const teamAddress = "/api/team-couple";

/** Asks somebody whose Crew ID is known to apply for jobs together. */
export async function askForTeam(crewId: string) {
  await memberApi(teamAddress, { method: "POST", body: { crewId } });
  refreshMemberData(teamAddress, overviewAddress);
}

/** Answers a request, takes one back or ends a link. */
export async function changeTeam(
  person: TeamCouplePerson,
  action: "accept" | TeamCoupleRemoveAction,
) {
  try {
    await memberApi(teamAddress, {
      method: action === "accept" ? "PATCH" : "DELETE",
      body: {
        relationshipId: person.relationshipId,
        action,
        expectedVersion: person.version,
      },
    });
  } finally {
    // Also after a refusal: then something has changed in the meantime.
    refreshMemberData(teamAddress, overviewAddress);
  }
}
