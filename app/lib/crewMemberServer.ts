import "server-only";

import { worksOnBoard } from "./accountRoles";
import { openAccount } from "./accountServer";
import type { OwnCrewProfile } from "./crewWorkspaceServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  type MemberRequest,
} from "./memberRequestServer";
import { noteFailure } from "./siteErrorsServer";

export type CrewMember = MemberRequest & { profile: OwnCrewProfile };

/**
 * The signed-in crew member or captain with their crew profile, or the answer
 * to send. Owners and managers have no such profile.
 */
export async function authenticateCrewMember(
  request: Request,
  {
    area,
    crewOnly,
    notLoaded,
  }: {
    /** Counts the requests to these pages, and names them in the error log. */
    area: "crew-photos" | "crew-profile";
    /** What everybody else is told. */
    crewOnly: string;
    notLoaded: string;
  },
): Promise<CrewMember | { response: Response }> {
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  const limited = memberRateLimit(`${area}:${member.user.id}`, 120, 600_000);
  if (limited) return { response: limited };

  try {
    const { role, profileId, crewId, name } = await openAccount(
      member.service,
      member.user.id,
    );
    if (!profileId || !worksOnBoard(role)) {
      return { response: apiFailure(crewOnly, 403, "crew_only") };
    }
    return { ...member, profile: { id: profileId, crewId, name } };
  } catch (error) {
    noteFailure(area, "owner_not_loaded", error);
    return { response: apiFailure(notLoaded, 500) };
  }
}
