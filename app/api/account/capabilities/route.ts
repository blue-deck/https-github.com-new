import { logAccountFailure, openAccount } from "../../../lib/accountServer";
import { isPlatformAdmin } from "../../../lib/employerAccess";
import {
  canManageYachts,
  marketplaceCapabilitiesForRole,
} from "../../../lib/marketplaceCapabilities";
import {
  apiFailure,
  authenticateMember,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const dynamic = "force-dynamic";

/** What the member's account may do. Every page asks this first. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;

  try {
    const account = await openAccount(member.service, member.user.id);
    const may = marketplaceCapabilitiesForRole(account.role);
    return privateNextResponse.json({
      ok: true,
      role: account.role,
      position: account.position,
      crewId: account.crewId,
      canManageYachts: canManageYachts(account.role),
      canPostJobs: account.canPublishJobs,
      canApplyToJobs: may.canApplyJobs,
      canUseCrewWorkspace: may.canUseCrewWorkspace,
      canSeeCrewPersonalDetails:
        account.canPublishJobs || isPlatformAdmin(member.user.app_metadata),
      profileHidden: account.profileHidden,
      blocksPeople: account.blocksPeople,
    });
  } catch (error) {
    logAccountFailure("account_not_opened", error);
    return apiFailure("Your account role could not be verified.", 503);
  }
}
