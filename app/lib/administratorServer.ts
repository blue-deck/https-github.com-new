import "server-only";

import { isPlatformAdmin } from "./employerAccess";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  type MemberRequest,
} from "./memberRequestServer";
import { isTrustedSameOriginMutation } from "./requestOriginServer";
import { noteFailure } from "./siteErrorsServer";

/**
 * The administrator who asks, or the answer for everybody else. For routes
 * that work on tables; whatever they change has to come from the site itself.
 */
export async function authenticateAdministrator(
  request: Request,
  what: string,
  /** How often one administrator can ask for it within ten minutes. */
  limit: number,
): Promise<MemberRequest | { response: Response }> {
  if (request.method !== "GET" && !isTrustedSameOriginMutation(request)) {
    return {
      response: apiFailure(
        "This request is not allowed.",
        403,
        "invalid_request",
      ),
    };
  }
  const member = await authenticateMember(request);
  if ("response" in member) return member;
  if (!isPlatformAdmin(member.user.app_metadata)) {
    return { response: administratorsOnly() };
  }
  const limited = memberRateLimit(
    `admin-${what}:${member.user.id}`,
    limit,
    10 * 60 * 1_000,
  );
  return limited ? { response: limited } : member;
}

/**
 * Administrator functions of the database check the account themselves, so no
 * route can forget it. This turns their refusal into an answer.
 */
export function administratorFailure(
  event: string,
  error: { code?: string; message?: string } | null,
) {
  if (error?.code === "42501") return administratorsOnly();
  noteFailure("administration", event, error);
  return apiFailure(
    "This could not be completed. Please try again.",
    500,
    "failed",
  );
}

function administratorsOnly() {
  return apiFailure(
    "This page is for BlueDeck administrators.",
    403,
    "administrator_only",
  );
}
