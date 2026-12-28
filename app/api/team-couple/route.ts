import { deliverSoon } from "../../lib/deliveriesServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../lib/memberRequestServer";
import { privateNextResponse } from "../../lib/privateApiResponse";
import { noteFailure } from "../../lib/siteErrorsServer";
import {
  isTeamCoupleRelationshipId,
  isTeamCoupleVersion,
  normalizeTeamCoupleCrewId,
} from "../../lib/teamCouple";
import { loadTeam } from "../../lib/teamServer";

const tenMinutes = 600_000;

/** Whom the member applies for jobs with, and the requests that wait. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`team:read:${user.id}`, 120, tenMinutes);
  if (limited) return limited;

  try {
    const dashboard = await loadTeam(service, user.id);
    return privateNextResponse.json({ ok: true, dashboard });
  } catch (error) {
    if ((error as { code?: string }).code === "42501") {
      return apiFailure(
        "Only crew and captain accounts apply for jobs together.",
        403,
        "crew_only",
      );
    }
    noteFailure("team-couple", "team_not_loaded", error);
    return apiFailure(
      "Your couple or team could not be loaded. Please try again.",
      500,
    );
  }
}

/** Asks somebody whose Crew ID is known to apply for jobs together. */
export async function POST(request: Request) {
  const member = await authenticateChange(request, "ask", 20);
  if ("response" in member) return member.response;
  const { body, service, user } = member;
  const crewId = normalizeTeamCoupleCrewId(body.crewId);
  if (!crewId) {
    return apiFailure("Enter a valid Crew ID.", 400, "invalid_crew_id");
  }

  const { error } = await service.rpc("bluedeck_invite_team_couple", {
    p_actor_user_id: user.id,
    p_recipient_public_crew_id: crewId,
  });
  if (error) return requestRefused(error);
  deliverSoon(service);
  return privateNextResponse.json({ ok: true }, { status: 201 });
}

/** Says yes to a request. */
export async function PATCH(request: Request) {
  const member = await authenticateChange(request, "answer", 45);
  if ("response" in member) return member.response;
  const { body, service, user } = member;
  const link = readLink(body);
  if (!link || body.action !== "accept") return invalidRequest();

  const { error } = await service.rpc("bluedeck_respond_team_couple", {
    p_actor_user_id: user.id,
    p_relationship_id: link.id,
    p_expected_version: link.version,
  });
  if (error) return changeRefused(error);
  deliverSoon(service);
  return privateNextResponse.json({ ok: true });
}

/** Takes a request back, says no to one, or ends a link. */
export async function DELETE(request: Request) {
  const member = await authenticateChange(request, "end", 45);
  if ("response" in member) return member.response;
  const { body, service, user } = member;
  const link = readLink(body);
  const { action } = body;
  if (
    !link ||
    (action !== "cancel" && action !== "decline" && action !== "remove")
  ) {
    return invalidRequest();
  }

  const { error } = await service.rpc("bluedeck_remove_team_couple", {
    p_actor_user_id: user.id,
    p_relationship_id: link.id,
    p_action: action,
    p_expected_version: link.version,
  });
  return error ? changeRefused(error) : privateNextResponse.json({ ok: true });
}

async function authenticateChange(
  request: Request,
  kind: string,
  limit: number,
) {
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  const limited = memberRateLimit(
    `team:${kind}:${member.user.id}`,
    limit,
    tenMinutes,
  );
  if (limited) return { response: limited };
  const body = await readMemberJson(request, 1024);
  return "response" in body ? body : { ...member, body: body.value };
}

/** The version says that nothing has changed since the member looked at it. */
function readLink({
  relationshipId,
  expectedVersion,
}: Record<string, unknown>) {
  return isTeamCoupleRelationshipId(relationshipId) &&
    isTeamCoupleVersion(expectedVersion)
    ? { id: relationshipId.trim().toLowerCase(), version: expectedVersion }
    : null;
}

type DatabaseRefusal = { code?: string; message?: string };

function requestRefused(error: DatabaseRefusal) {
  const { code, message = "" } = error;
  if (code === "22023" && message.includes("your own")) {
    return apiFailure("This is your own Crew ID.", 400, "own_crew_id");
  }
  // Somebody who has blocked this member looks like nobody.
  if (code === "22023") {
    return apiFailure(
      "Nobody can be asked with this Crew ID. Check it and try again.",
      404,
      "not_found",
    );
  }
  if (code === "42501") {
    return apiFailure(
      "This account cannot link up with others at the moment.",
      403,
      "unavailable",
    );
  }
  if (code === "BD002") {
    return apiFailure(
      "You blocked this person. Remove the block in Settings first.",
      409,
      "blocked",
    );
  }
  if (code === "23505") {
    return apiFailure(
      "You are linked with this person already, or a request is waiting.",
      409,
      "already_linked",
    );
  }
  if (code === "54000" && message.includes("pending")) {
    return apiFailure(
      "Too many requests are waiting for an answer. Please try again later.",
      409,
      "too_many_waiting",
    );
  }
  return code === "54000" ? teamIsFull() : notSaved(error);
}

function changeRefused(error: DatabaseRefusal) {
  const { code = "" } = error;
  if (code === "54000") return teamIsFull();
  return ["22023", "40001", "42501", "P0002"].includes(code)
    ? apiFailure("This has changed in the meantime.", 409, "changed")
    : notSaved(error);
}

function teamIsFull() {
  return apiFailure("A team can have up to eight people.", 409, "team_full");
}

function notSaved(error: DatabaseRefusal) {
  noteFailure("team-couple", "change_failed", error);
  return apiFailure("This could not be saved. Please try again.", 500);
}

function invalidRequest() {
  return apiFailure("The request is not valid.", 400, "invalid_request");
}
