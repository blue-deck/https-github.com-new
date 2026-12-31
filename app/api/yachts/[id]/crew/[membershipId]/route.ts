import { isCanonicalUuid } from "../../../../../lib/activeBearerClaims";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
} from "../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../lib/privateApiResponse";
import { getPosition } from "../../../../../lib/yachtOperations";
import {
  authenticateYachtMember,
  authenticateYachtOwner,
  logYachtFailure,
} from "../../../../../lib/yachtAccessServer";

type RouteContext = {
  params: Promise<{ id: string; membershipId: string }>;
};

/** Changes the position on this yacht. Names stay with the crew member. */
export async function PATCH(request: Request, context: RouteContext) {
  const params = await context.params;
  const owner = await authenticateYachtOwner(request, params.id);
  if ("response" in owner) return owner.response;
  const { service, user, yacht } = owner;

  const membershipId = params.membershipId.trim().toLowerCase();
  if (!isCanonicalUuid(membershipId)) return memberNotFound();
  const limited = memberRateLimit(`yacht-crew:${user.id}`, 60, 10 * 60_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 2_048);
  if ("response" in body) return body.response;
  const position = getPosition(
    typeof body.value.position === "string" ? body.value.position.trim() : "",
  );
  if (!position) {
    return apiFailure(
      "Select a valid yacht position.",
      400,
      "invalid_position",
    );
  }

  const { data, error } = await service
    .from("yacht_crew_memberships")
    .update({ position: position.title, department: position.department })
    .eq("id", membershipId)
    .eq("yacht_id", yacht.id)
    .eq("status", "active")
    .select("id")
    .maybeSingle();
  if (error) {
    logYachtFailure("crew_position_failed", error, yacht.id);
    return apiFailure("The yacht position could not be saved.", 500);
  }
  return data
    ? privateNextResponse.json({
        ok: true,
        position: position.title,
        department: position.department,
      })
    : memberNotFound();
}

/**
 * Takes a crew member off the yacht, or lets somebody leave it. The profile
 * stays with the person.
 */
export async function DELETE(request: Request, context: RouteContext) {
  const params = await context.params;
  const member = await authenticateYachtMember(request, params.id);
  if ("response" in member) return member.response;
  const { service, user, yacht } = member;

  const membershipId = params.membershipId.trim().toLowerCase();
  if (!isCanonicalUuid(membershipId)) return memberNotFound();
  if (member.place !== "captain" && membershipId !== member.membership?.id) {
    return apiFailure(
      "Only the captain who added this yacht can manage it.",
      403,
      "captain_only",
    );
  }
  const limited = memberRateLimit(`yacht-crew:${user.id}`, 60, 10 * 60_000);
  if (limited) return limited;

  // The database checks the captain again, but not which yacht is open.
  const membership = await service
    .from("yacht_crew_memberships")
    .select("id")
    .eq("id", membershipId)
    .eq("yacht_id", yacht.id)
    .maybeSingle();
  if (membership.error) {
    logYachtFailure("crew_lookup_failed", membership.error, yacht.id);
    return apiFailure("The crew member could not be removed.", 500);
  }
  if (!membership.data) return memberNotFound();

  const { data, error } = await service.rpc("bluedeck_end_yacht_membership", {
    p_actor_user_id: user.id,
    p_membership_id: membershipId,
  });
  if (error) {
    logYachtFailure("crew_remove_failed", error, yacht.id);
    return apiFailure("The crew member could not be removed.", 500);
  }
  if (data?.ok !== true) return memberNotFound();
  return privateNextResponse.json({
    ok: true,
    openChecklists: Number(data.open_checklists) || 0,
  });
}

function memberNotFound() {
  return apiFailure(
    "This person is no longer on board.",
    404,
    "member_not_found",
  );
}
