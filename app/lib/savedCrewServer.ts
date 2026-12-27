import "server-only";

import { crewPersonalDetailsAccess } from "./crewPersonalDetailsServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  type MemberRequest,
} from "./memberRequestServer";

/** The signed-in account, when it is one that hires crew. */
export async function savedCrewMember(
  request: Request,
  purpose: "read" | "change",
  limit: number,
): Promise<MemberRequest | { response: Response }> {
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  const limited = memberRateLimit(
    `saved-crew:${purpose}:${member.user.id}`,
    limit,
    600_000,
  );
  if (limited) return { response: limited };

  const access = await crewPersonalDetailsAccess(member.service, member.user);
  if (access === "allowed") return member;
  return {
    response:
      access === "denied"
        ? apiFailure(
            "Only captain and yacht accounts can save crew.",
            403,
            "hiring_account_required",
          )
        : apiFailure("Your account role could not be verified.", 503),
  };
}
