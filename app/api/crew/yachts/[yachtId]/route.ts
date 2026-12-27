import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import {
  loadActiveMembership,
  loadCrewYachts,
  loadOwnCrewProfile,
} from "../../../../lib/crewWorkspaceServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { loadYachtDocuments } from "../../../../lib/yachtDocumentsServer";
import {
  logYachtFailure,
  yachtNotFound,
} from "../../../../lib/yachtOwnerServer";

type RouteContext = { params: Promise<{ yachtId: string }> };

/** A yacht as its crew sees it: the captain and the shared documents. */
export async function GET(request: Request, context: RouteContext) {
  const boarding = await findBoarding(request, context);
  if ("response" in boarding) return boarding.response;
  const { service, membership, yachtId } = boarding;

  try {
    const [[yacht], documents] = await Promise.all([
      loadCrewYachts(service, [membership]),
      loadYachtDocuments(service, yachtId, { sharedOnly: true }),
    ]);
    return yacht
      ? privateNextResponse.json({ ok: true, yacht: { ...yacht, documents } })
      : yachtNotFound();
  } catch (error) {
    logYachtFailure("crew_yacht_failed", error, yachtId);
    return apiFailure("This yacht could not be loaded. Please try again.", 500);
  }
}

/** The crew member leaves the yacht. */
export async function DELETE(request: Request, context: RouteContext) {
  const boarding = await findBoarding(request, context);
  if ("response" in boarding) return boarding.response;
  const { service, membership, user, yachtId } = boarding;

  const limited = memberRateLimit(`yacht:leave:${user.id}`, 20, 600_000);
  if (limited) return limited;
  const { data, error } = await service.rpc("bluedeck_end_yacht_membership", {
    p_actor_user_id: user.id,
    p_membership_id: membership.id,
  });
  if (error) {
    logYachtFailure("crew_leave_failed", error, yachtId);
    return apiFailure("You could not leave the yacht. Please try again.", 500);
  }
  return data?.ok === true
    ? privateNextResponse.json({ ok: true })
    : yachtNotFound();
}

async function findBoarding(request: Request, context: RouteContext) {
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  const yachtId = (await context.params).yachtId.trim().toLowerCase();
  if (!isCanonicalUuid(yachtId)) return { response: yachtNotFound() };

  try {
    const profile = await loadOwnCrewProfile(member.service, member.user.id);
    const membership = profile
      ? await loadActiveMembership(member.service, profile.id, yachtId)
      : null;
    return membership
      ? { ...member, membership, yachtId }
      : { response: yachtNotFound() };
  } catch (error) {
    logYachtFailure("crew_membership_failed", error, yachtId);
    return {
      response: apiFailure(
        "This yacht could not be loaded. Please try again.",
        500,
      ),
    };
  }
}
