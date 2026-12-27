import "server-only";

import {
  createClient,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { isPlatformAdmin } from "./employerAccess";
import { authenticateActiveBearer } from "./activeBearerServer";
import { resolveSupabaseUrl } from "./supabaseConfig";

type EmployerClients = {
  user: User;
  serviceClient: SupabaseClient;
};

type AdminEmployerClients = EmployerClients & {
  adminUser: User;
};

type ClientFailure = {
  error: string;
  status: number;
};

export async function authenticatedEmployerClients(
  request: NextRequest,
): Promise<EmployerClients | ClientFailure> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    logEmployerAccessError("configuration_missing");
    return {
      error: "Employer access is temporarily unavailable.",
      status: 503,
    };
  }

  const token = bearerToken(request);
  if (!token) {
    return { error: "Login session is required.", status: 401 };
  }

  const resolvedUrl = resolveSupabaseUrl(supabaseUrl);
  const authClient = createClient(resolvedUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const serviceClient = createClient(resolvedUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const authenticated = await authenticateActiveBearer({
      token,
      authClient,
      serviceClient,
    });
    if (!authenticated.ok) {
      if (authenticated.reason === "account_not_ready") {
        logEmployerAccessError(
          "account_provisioning_incomplete",
          authenticated.cause,
        );
      } else if (authenticated.reason === "session_check_unavailable") {
        logEmployerAccessError(
          "authentication_failed",
          authenticated.cause,
        );
      }
      return { error: authenticated.error, status: authenticated.status };
    }

    return { user: authenticated.user, serviceClient };
  } catch (error) {
    logEmployerAccessError("authentication_failed", error);
    return {
      error: "Login session could not be verified.",
      status: 503,
    };
  }
}

export async function adminEmployerClients(
  request: NextRequest,
): Promise<AdminEmployerClients | ClientFailure> {
  const clients = await authenticatedEmployerClients(request);
  if ("error" in clients) return clients;

  try {
    const freshAdminResponse =
      await clients.serviceClient.auth.admin.getUserById(clients.user.id);
    const adminUser = freshAdminResponse.data.user;

    if (freshAdminResponse.error) {
      logEmployerAccessError(
        "administrator_lookup_failed",
        freshAdminResponse.error,
        { actorUserId: clients.user.id },
      );
      return {
        error: "Platform administrator access could not be verified.",
        status: 503,
      };
    }

    if (
      !adminUser ||
      !isPlatformAdmin(adminUser.app_metadata as Record<string, unknown>)
    ) {
      return {
        error: "Platform administrator access is required.",
        status: 403,
      };
    }

    return { ...clients, adminUser };
  } catch (error) {
    logEmployerAccessError("administrator_verification_failed", error, {
      actorUserId: clients.user.id,
    });
    return {
      error: "Platform administrator access could not be verified.",
      status: 503,
    };
  }
}

function logEmployerAccessError(
  event: string,
  error?: unknown,
  context: Record<string, string | number | boolean | null | undefined> = {},
) {
  console.error("[employer-access]", {
    event,
    ...context,
    error: safeError(error),
  });
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function bearerToken(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  if (!authorization || authorization.length > 8192) return "";

  const match = authorization.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] || "";
}

function safeError(error: unknown) {
  if (!error) return undefined;
  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }
  if (!isRecord(error)) return { message: String(error) };

  return {
    code: cleanText(error.code) || undefined,
    message: cleanText(error.message) || "Unknown server error",
  };
}
