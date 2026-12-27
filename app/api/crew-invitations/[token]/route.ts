import { createClient } from "@supabase/supabase-js";
import { isCanonicalUuid } from "../../../lib/activeBearerClaims";
import { loadOwnInvitations } from "../../../lib/crewWorkspaceServer";
import { deliverSoon } from "../../../lib/deliveriesServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
  type MemberRequest,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { resolveSupabaseUrl } from "../../../lib/supabaseConfig";

type RouteContext = { params: Promise<{ token: string }> };

/**
 * An invitation link may be forwarded, so without a session it only tells the
 * position. Yacht and captain are named to the invited person alone.
 */
export async function GET(request: Request, context: RouteContext) {
  const token = readToken((await context.params).token);
  if (!token) return invitationNotFound();

  const signedIn = Boolean(request.headers.get("authorization"));
  const member = signedIn ? await authenticateMember(request) : null;
  if (member && "response" in member) return member.response;
  const service = member ? member.service : createServiceClient();
  if (!service) return invitationUnavailable();

  const { data, error } = await service
    .from("crew_invitations")
    .select(
      "id,crew_profile_id,public_crew_id,invited_email,position,department,status,expires_at",
    )
    .eq("token", token)
    .maybeSingle();
  if (error) {
    logFailure("lookup_failed", error);
    return apiFailure("Invitation could not be loaded.", 500);
  }
  if (!data) return invitationNotFound();

  const status = text(data.status);
  const summary = {
    position: text(data.position) || "Yacht crew",
    department: text(data.department) || "Crew",
    recipientLabel:
      text(data.public_crew_id) || maskEmail(text(data.invited_email)),
  };

  try {
    if (status === "accepted") {
      const profile = data.crew_profile_id
        ? await service
            .from("crew_profiles")
            .select("user_id")
            .eq("id", data.crew_profile_id)
            .maybeSingle()
        : null;
      if (profile?.error) throw profile.error;
      return privateNextResponse.json({
        ok: true,
        invitation: {
          ...summary,
          status: "accepted",
          yours: member ? profile?.data?.user_id === member.user.id : null,
        },
      });
    }
    if (status !== "pending" || Date.parse(data.expires_at) <= Date.now()) {
      return invitationClosed();
    }

    const own = member
      ? (await loadOwnInvitations(service, member.user.id)).find(
          (invitation) => invitation.token === token,
        )
      : undefined;
    return privateNextResponse.json({
      ok: true,
      invitation: {
        ...summary,
        status: "pending",
        yours: member ? Boolean(own) : null,
        yachtName: own?.yachtName || null,
        captainName: own?.captainName || null,
        expiresAt: data.expires_at,
      },
    });
  } catch (failure) {
    logFailure("details_failed", failure);
    return apiFailure("Invitation could not be loaded.", 500);
  }
}

/** Accepts or declines the invitation. */
export async function POST(request: Request, context: RouteContext) {
  const token = readToken((await context.params).token);
  if (!token) return invitationNotFound();
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `crew-invitation-answer:${member.user.id}`,
    30,
    600_000,
  );
  if (limited) return limited;
  const body = await readMemberJson(request, 1024);
  if ("response" in body) return body.response;
  if (!text(member.user.email) || !member.user.email_confirmed_at) {
    return emailNotVerified();
  }

  if (body.value.answer === "accept") return accept(member, token);
  if (body.value.answer === "decline") return decline(member, token);
  return apiFailure("The request is not valid.", 400, "invalid_request");
}

async function accept({ service, user }: MemberRequest, token: string) {
  const { data, error } = await service.rpc("bluedeck_accept_crew_invitation", {
    p_token: token,
    p_user_id: user.id,
    p_full_name:
      text(user.user_metadata?.full_name) ||
      text(user.email).split("@")[0] ||
      "BlueDeck crew",
  });
  if (error) {
    logFailure("accept_failed", error);
    return error.code === "40001"
      ? apiFailure(
          "This invitation changed while it was being accepted.",
          409,
          "changed",
        )
      : apiFailure("Invitation could not be accepted.", 500);
  }
  if (data?.ok !== true) return refusal(text(data?.reason));
  deliverSoon(service);
  return privateNextResponse.json({ ok: true });
}

async function decline({ service, user }: MemberRequest, token: string) {
  const { data, error } = await service.rpc(
    "bluedeck_decline_crew_invitation",
    { p_token: token, p_user_id: user.id },
  );
  if (error) {
    logFailure("decline_failed", error);
    return apiFailure("Invitation could not be declined.", 500);
  }
  if (data?.ok !== true) return refusal(text(data?.reason));
  deliverSoon(service);
  return privateNextResponse.json({ ok: true });
}

function refusal(reason: string) {
  if (reason === "not_found") return invitationNotFound();
  if (reason === "verified_email_required") return emailNotVerified();
  if (reason === "forbidden") {
    return apiFailure(
      "This invitation belongs to another account.",
      403,
      "other_account",
    );
  }
  if (reason === "issuer_inactive") {
    return apiFailure(
      "The captain can no longer add crew to this yacht.",
      409,
      "captain_inactive",
    );
  }
  if (reason === "membership_conflict" || reason === "already_claimed") {
    return apiFailure(
      "This invitation is already connected to another crew record.",
      409,
      "already_claimed",
    );
  }
  return invitationClosed();
}

function invitationNotFound() {
  return apiFailure("Invitation not found.", 404, "not_found");
}

function invitationClosed() {
  return apiFailure("This invitation is no longer active.", 410, "closed");
}

function invitationUnavailable() {
  return apiFailure("Invitation service is unavailable.", 503, "unavailable");
}

function emailNotVerified() {
  return apiFailure(
    "A verified account email is required.",
    403,
    "email_not_verified",
  );
}

function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(resolveSupabaseUrl(url), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function readToken(value: string) {
  const token = value.trim().toLowerCase();
  return isCanonicalUuid(token) ? token : "";
}

function maskEmail(value: string) {
  const email = value.toLowerCase();
  const separator = email.lastIndexOf("@");
  if (separator <= 0 || separator === email.length - 1) return "";
  return `${email[0]}***${email.slice(separator)}`;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function logFailure(event: string, error: unknown) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code).slice(0, 40)
      : undefined;
  console.error("[crew-invitation]", { event, code });
}
