import "server-only";

import type { JwtPayload, SupabaseClient, User } from "@supabase/supabase-js";
import {
  activeBearerClaimsAreValid,
  isCanonicalUuid,
} from "./activeBearerClaims";
import {
  accountProvisioningIsReady,
  recoverSignupAccount,
} from "./accountProvisioningServer";
import { isAuthServiceFailure } from "./authSessionErrors";
import { noteFailure } from "./siteErrorsServer";

export type ActiveBearerFailureReason =
  "invalid_session" | "account_not_ready" | "session_check_unavailable";

export type ActiveBearerFailure = {
  ok: false;
  reason: ActiveBearerFailureReason;
  error: string;
  status: 401 | 403 | 503;
  cause?: unknown;
};

export type ActiveBearerSuccess = {
  ok: true;
  user: User;
  claims: JwtPayload;
};

export async function authenticateActiveBearer({
  token,
  authClient,
  serviceClient,
}: {
  token: string;
  authClient: SupabaseClient;
  serviceClient: SupabaseClient;
}): Promise<ActiveBearerSuccess | ActiveBearerFailure> {
  try {
    // Every member request passes here, so the two run at the same time.
    const [userResponse, claimsResponse] = await Promise.all([
      authClient.auth.getUser(token),
      // This one throws for a token that is out of date.
      authClient.auth
        .getClaims(token)
        .catch((error: unknown) => ({ data: null, error })),
    ]);
    const problem = userResponse.error || claimsResponse.error;
    if (problem) {
      return isAuthServiceFailure(problem)
        ? sessionUnknown(problem)
        : invalidSession(problem);
    }
    const user = userResponse.data.user;
    const claims = claimsResponse.data?.claims;
    if (
      !user ||
      !isCanonicalUuid(user.id) ||
      !claims ||
      !activeBearerClaimsAreValid(claims, user.id)
    ) {
      return invalidSession();
    }

    const sessionIsLive = () =>
      serviceClient.rpc("bluedeck_bearer_session_is_live", {
        p_user_id: user.id,
        p_session_id: claims.session_id,
      });
    let session = await sessionIsLive();
    if (session.error) return sessionUnknown(session.error);

    // The database only counts a session of an account that is set up. Almost
    // every request ends here; the rest finds out which of the two is missing.
    if (session.data !== true) {
      let provisioning = await accountProvisioningIsReady(
        serviceClient,
        user.id,
      );
      if (provisioning.ready) return invalidSession();
      if (!provisioning.error) {
        // Only verified password sessions reach this service-only recovery path.
        // The database rechecks the live session and recovers pending signups
        // without changing existing roles, profile data, or failed-account state.
        provisioning = await recoverSignupAccount(
          serviceClient,
          user.id,
          claims.session_id as string,
        );
      }
      if (provisioning.error) {
        noteFailure("sign-in", "account_not_checked", provisioning.error);
        return {
          ok: false,
          reason: "session_check_unavailable",
          error: "Account setup could not be verified. Please try again.",
          status: 503,
          cause: provisioning.error,
        };
      }
      if (!provisioning.ready) {
        noteFailure("sign-in", "account_not_ready");
        return {
          ok: false,
          reason: "account_not_ready",
          error: "Account setup is incomplete.",
          status: 403,
        };
      }
      session = await sessionIsLive();
      if (session.error) return sessionUnknown(session.error);
      if (session.data !== true) return invalidSession();
    }

    return { ok: true, user, claims };
  } catch (cause) {
    return sessionUnknown(cause);
  }
}

function sessionUnknown(cause: unknown): ActiveBearerFailure {
  noteFailure("sign-in", "session_not_checked", cause);
  return {
    ok: false,
    reason: "session_check_unavailable",
    error: "Login session could not be verified.",
    status: 503,
    cause,
  };
}

function invalidSession(cause?: unknown): ActiveBearerFailure {
  return {
    ok: false,
    reason: "invalid_session",
    error: "Login session is invalid.",
    status: 401,
    cause,
  };
}
