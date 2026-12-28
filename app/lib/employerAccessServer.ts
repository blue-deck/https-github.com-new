import "server-only";

import {
  createClient,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { authenticateActiveBearer } from "./activeBearerServer";
import { noteFailure } from "./siteErrorsServer";
import { resolveSupabaseUrl } from "./supabaseConfig";

type EmployerClients = {
  user: User;
  serviceClient: SupabaseClient;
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
    noteFailure("employer-access", "configuration_missing");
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
      return { error: authenticated.error, status: authenticated.status };
    }

    return { user: authenticated.user, serviceClient };
  } catch (error) {
    noteFailure("employer-access", "authentication_failed", error);
    return {
      error: "Login session could not be verified.",
      status: 503,
    };
  }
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
