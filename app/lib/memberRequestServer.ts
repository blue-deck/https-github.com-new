import "server-only";

import {
  createClient,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import { authenticateActiveBearer } from "./activeBearerServer";
import { privateNextResponse } from "./privateApiResponse";
import { refusedWordsMessage } from "./refusedWords";
import { readLimitedJsonObjectDetailed } from "./requestBodyServer";
import { consumeRequestRateLimit } from "./requestRateLimitServer";
import { resolveSupabaseUrl } from "./supabaseConfig";

/** A signed-in member with the two database clients an API route needs. */
export type MemberRequest = {
  user: User;
  token: string;
  /** The sign-in on this device; it ends when somebody signs out there. */
  sessionId: string;
  /** Works with the member's own permissions. */
  client: SupabaseClient;
  /** Works with full permissions: check authority before every use. */
  service: SupabaseClient;
};

type Refusal = { response: Response };

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false },
} as const;

export function apiFailure(
  error: string,
  status: number,
  code?: string,
  headers?: HeadersInit,
) {
  return privateNextResponse.json(
    { ok: false, error, ...(code ? { code } : {}) },
    { status, headers },
  );
}

/** The answer when the database refused a text because of its words. */
export function refusedWordsFailure() {
  return apiFailure(refusedWordsMessage, 400, "refused_words");
}

export async function authenticateMember(
  request: Request,
): Promise<MemberRequest | Refusal> {
  const token = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  if (!token) {
    return {
      response: apiFailure("Login session is required.", 401, "login_required"),
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    return {
      response: apiFailure(
        "This service is temporarily unavailable.",
        503,
        "unavailable",
      ),
    };
  }

  const resolvedUrl = resolveSupabaseUrl(url);
  const authClient = createClient(resolvedUrl, anonKey, clientOptions);
  const service = createClient(resolvedUrl, serviceKey, clientOptions);
  const authenticated = await authenticateActiveBearer({
    token,
    authClient,
    serviceClient: service,
  });
  if (!authenticated.ok) {
    return {
      response: apiFailure(
        authenticated.error,
        authenticated.status,
        authenticated.reason,
      ),
    };
  }

  return {
    user: authenticated.user,
    token,
    sessionId: String(authenticated.claims.session_id),
    client: createClient(resolvedUrl, anonKey, {
      ...clientOptions,
      global: { headers: { Authorization: `Bearer ${token}` } },
    }),
    service,
  };
}

/** Returns a 429 answer once the member goes over the limit, otherwise null. */
export function memberRateLimit(
  key: string,
  limit: number,
  windowMilliseconds: number,
) {
  const result = consumeRequestRateLimit(key, limit, windowMilliseconds);
  return result.allowed
    ? null
    : apiFailure(
        "Too many requests. Please wait a moment and try again.",
        429,
        "rate_limited",
        { "Retry-After": String(result.retryAfterSeconds) },
      );
}

export async function readMemberJson(
  request: Request,
  maximumBytes: number,
): Promise<{ value: Record<string, unknown> } | Refusal> {
  const body = await readLimitedJsonObjectDetailed(request, maximumBytes);
  if (body.ok) return { value: body.value };
  return {
    response:
      body.error === "content-type"
        ? apiFailure("The request must use JSON.", 415, "invalid_request")
        : body.error === "too-large"
          ? apiFailure("The request is too large.", 413, "too_large")
          : apiFailure("The request is not valid.", 400, "invalid_request"),
  };
}
