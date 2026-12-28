import type {
  AccountCapabilities,
  AccountPerson,
} from "../../../lib/accountCapabilities";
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
import { crewPhotoLink } from "../../../lib/photoLinksServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const dynamic = "force-dynamic";

/** Who the member is and what the account may do. Every page asks this. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;

  try {
    const account = await openAccount(service, user.id);
    const may = marketplaceCapabilitiesForRole(account.role);
    const isAdmin = isPlatformAdmin(user.app_metadata);
    return privateNextResponse.json({
      ok: true,
      name: account.name,
      email: user.email || "",
      photo: crewPhotoLink(account.photo, [account.profileId, user.id]),
      isAdmin,
      role: account.role,
      position: account.position,
      crewId: account.crewId,
      canManageYachts: canManageYachts(account.role),
      canPostJobs: account.canPublishJobs,
      canApplyToJobs: may.canApplyJobs,
      canUseCrewWorkspace: may.canUseCrewWorkspace,
      canSeeCrewPersonalDetails: account.canPublishJobs || isAdmin,
      profileHidden: account.profileHidden,
      blocksPeople: account.blocksPeople,
    } satisfies AccountPerson & AccountCapabilities & { ok: true });
  } catch (error) {
    logAccountFailure("account_not_opened", error);
    return apiFailure("Your account role could not be verified.", 503);
  }
}
