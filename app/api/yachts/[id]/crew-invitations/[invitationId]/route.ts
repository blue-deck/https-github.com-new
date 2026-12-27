import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import { invitationFailure } from "../../../../../lib/crewInvitationServer";
import {
  apiFailure,
  memberRateLimit,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";
import { absoluteSiteUrl } from "../../../../../lib/site";
import {
  authenticateYachtOwner,
  logYachtFailure,
} from "../../../../../lib/yachtOwnerServer";

type RouteContext = {
  params: Promise<{ id: string; invitationId: string }>;
};

/** Sends an invitation again: a new one with its own link and 14 more days. */
export async function POST(request: Request, context: RouteContext) {
  const target = await openInvitation(request, context);
  if ("response" in target) return target.response;
  const { service, user, yacht, invitationId } = target;

  const token = crypto.randomUUID();
  const link = absoluteSiteUrl(`/invitations/${token}`);
  const { data, error } = await service.rpc("bluedeck_renew_crew_invitation", {
    p_actor_user_id: user.id,
    p_invitation_id: invitationId,
    p_token: token,
    p_invite_link: link,
  });
  if (error) {
    logYachtFailure("invitation_renew_failed", error, yacht.id);
    return invitationFailure(error);
  }
  return data?.ok === true
    ? privateNextResponse.json({
        ok: true,
        invitation: { id: String(data.id || ""), link },
      })
    : invitationClosed();
}

/** Takes an invitation back. Its link stops working at once. */
export async function DELETE(request: Request, context: RouteContext) {
  const target = await openInvitation(request, context);
  if ("response" in target) return target.response;
  const { service, user, yacht, invitationId } = target;

  const { data, error } = await service.rpc("bluedeck_cancel_crew_invitation", {
    p_actor_user_id: user.id,
    p_invitation_id: invitationId,
  });
  if (error) {
    logYachtFailure("invitation_cancel_failed", error, yacht.id);
    return apiFailure("The invitation could not be cancelled.", 500);
  }
  return data?.ok === true
    ? privateNextResponse.json({ ok: true })
    : invitationClosed();
}

async function openInvitation(request: Request, context: RouteContext) {
  const params = await context.params;
  const owner = await authenticateYachtOwner(request, params.id);
  if ("response" in owner) return owner;
  const limited = memberRateLimit(
    `crew-invitation-change:${owner.user.id}`,
    40,
    10 * 60_000,
  );
  if (limited) return { response: limited };

  const invitationId = params.invitationId.trim().toLowerCase();
  if (!isCanonicalUuid(invitationId)) return { response: invitationClosed() };
  // The database checks the captain again, but not which yacht is open.
  const { data, error } = await owner.service
    .from("crew_invitations")
    .select("id")
    .eq("id", invitationId)
    .eq("yacht_id", owner.yacht.id)
    .maybeSingle();
  if (error) {
    logYachtFailure("invitation_lookup_failed", error, owner.yacht.id);
    return {
      response: apiFailure("The invitation could not be loaded.", 500),
    };
  }
  return data ? { ...owner, invitationId } : { response: invitationClosed() };
}

function invitationClosed() {
  return apiFailure(
    "This invitation has already been answered or cancelled.",
    409,
    "invitation_closed",
  );
}
