import { invitationFailure } from "../../../../lib/crewInvitationServer";
import { deliverSoon, sendsEmails } from "../../../../lib/deliveriesServer";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import { absoluteSiteUrl } from "../../../../lib/site";
import { getPosition } from "../../../../lib/yachtOperations";
import {
  authenticateYachtOwner,
  logYachtFailure,
} from "../../../../lib/yachtOwnerServer";

type RouteContext = { params: Promise<{ id: string }> };

const allowedFields = new Set(["crewId", "email", "position"]);

/** Invites one person by Crew ID or by e-mail address. */
export async function POST(request: Request, context: RouteContext) {
  const owner = await authenticateYachtOwner(
    request,
    (await context.params).id,
  );
  if ("response" in owner) return owner.response;
  const { service, user, yacht } = owner;

  const limited = memberRateLimit(
    `crew-invitation:${user.id}`,
    20,
    10 * 60_000,
  );
  if (limited) return limited;
  const body = await readMemberJson(request, 8_192);
  if ("response" in body) return body.response;
  const { value } = body;
  if (
    Object.keys(value).some((key) => !allowedFields.has(key)) ||
    ![value.crewId, value.email, value.position].every(isOptionalText)
  ) {
    return apiFailure("Invalid invitation request.", 400, "invalid_request");
  }

  const crewId = text(value.crewId).toUpperCase();
  const email = text(value.email).toLowerCase();
  if (!crewId && !email) {
    return apiFailure(
      "Enter a Crew ID or an email address.",
      400,
      "recipient_required",
    );
  }
  if (crewId && !/^[A-Z0-9_-]{1,64}$/.test(crewId)) {
    return apiFailure("Enter a valid Crew ID.", 400, "invalid_crew_id");
  }
  if (
    email &&
    (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    return apiFailure("Enter a valid email address.", 400, "invalid_email");
  }
  const position = getPosition(text(value.position));
  if (!position) {
    return apiFailure(
      "Select a valid yacht position.",
      400,
      "invalid_position",
    );
  }

  const token = crypto.randomUUID();
  const link = absoluteSiteUrl(`/invitations/${token}`);
  const { data, error } = await service.rpc("bluedeck_issue_crew_invitation", {
    p_actor_user_id: user.id,
    p_yacht_id: yacht.id,
    p_crew_id: crewId || null,
    p_invited_email: email || null,
    p_position: position.title,
    p_department: position.department,
    p_token: token,
    p_invite_link: link,
  });
  if (error) {
    logYachtFailure("invitation_failed", error, yacht.id);
    return invitationFailure(error);
  }
  deliverSoon(service);
  return privateNextResponse.json(
    {
      ok: true,
      invitation: { id: text(data?.id), link },
      // Somebody without an account hears of it only by e-mail or from the
      // captain. Whether this address has one stays unsaid.
      sendsEmails: await sendsEmails(service),
    },
    { status: 201 },
  );
}

function isOptionalText(value: unknown) {
  return value === undefined || value === null || typeof value === "string";
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
