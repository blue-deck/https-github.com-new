import type {
  AccountCapabilities,
  AccountPerson,
} from "../../../lib/accountCapabilities";
import { canManageYachts, worksOnBoard } from "../../../lib/accountRoles";
import { logAccountFailure, openAccount } from "../../../lib/accountServer";
import {
  apiFailure,
  authenticateMember,
} from "../../../lib/memberRequestServer";
import { crewPhotoLink } from "../../../lib/photoLinksServer";
import { isPlatformAdmin } from "../../../lib/platformAdmin";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const dynamic = "force-dynamic";

/** Who the member is and what the account may do. Every page asks this. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;

  try {
    const account = await openAccount(service, user.id);
    return privateNextResponse.json({
      ok: true,
      name: account.name,
      email: user.email || "",
      photo: crewPhotoLink(account.photo, [account.profileId, user.id]),
      isAdmin: isPlatformAdmin(user.app_metadata),
      role: account.role,
      position: account.position,
      crewId: account.crewId,
      canManageYachts: canManageYachts(account.role),
      worksOnBoard: worksOnBoard(account.role),
      yachts: account.yachts,
      blocksPeople: account.blocksPeople,
    } satisfies AccountPerson & AccountCapabilities & { ok: true });
  } catch (error) {
    logAccountFailure("account_not_opened", error);
    return apiFailure("Your account role could not be verified.", 503);
  }
}
