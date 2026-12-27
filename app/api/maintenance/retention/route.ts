import { timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import {
  drainStorageDeletions,
  isUuid,
  logMaintenanceFailure,
  mapWithConcurrency,
} from "../../../lib/storageDeletionServer";
import { resolveSupabaseUrl } from "../../../lib/supabaseConfig";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  if (!hasValidCronAuthorization(request)) {
    return privateJson({ ok: false, error: "Unauthorized." }, 401);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  if (!supabaseUrl || !serviceRoleKey) {
    return privateJson(
      { ok: false, error: "Maintenance is unavailable." },
      503,
    );
  }

  const serviceClient = createClient(
    resolveSupabaseUrl(supabaseUrl),
    serviceRoleKey,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const drainDeadline = Date.now() + 45_000;
  let infrastructureFailures = 0;

  const databasePhase = await serviceClient.rpc(
    "bluedeck_run_retention_database_phase",
  );
  if (databasePhase.error) {
    infrastructureFailures += 1;
    logMaintenanceFailure("database_phase", databasePhase.error.code);
  }

  const storageDrain = await drainStorageDeletions(
    serviceClient,
    drainDeadline,
  );
  infrastructureFailures += storageDrain.infrastructureFailures;
  const signupDrain = await drainStaleSignups(serviceClient, drainDeadline);
  infrastructureFailures += signupDrain.infrastructureFailures;

  const queueHealth = await serviceClient.rpc(
    "bluedeck_storage_deletion_queue_health",
  );
  if (queueHealth.error) {
    infrastructureFailures += 1;
    logMaintenanceFailure("queue_health", queueHealth.error.code);
  }

  const failedQueueItems = readNonNegativeInteger(queueHealth.data, "failed");
  const workFailures =
    storageDrain.retrying + signupDrain.retrying + failedQueueItems;
  const healthy = infrastructureFailures === 0 && workFailures === 0;
  return privateJson(
    {
      ok: healthy,
      database: databasePhase.data || null,
      storage: {
        claimed: storageDrain.claimed,
        deleted: storageDrain.deleted,
        retrying: storageDrain.retrying,
      },
      accounts: {
        claimed: signupDrain.claimed,
        deleted: signupDrain.deleted,
        retrying: signupDrain.retrying,
      },
      queue: queueHealth.data || null,
    },
    healthy ? 200 : 503,
  );
}

async function drainStaleSignups(
  serviceClient: SupabaseClient,
  deadline: number,
) {
  let claimed = 0;
  let deleted = 0;
  let infrastructureFailures = 0;

  for (let batch = 0; batch < 5 && Date.now() < deadline; batch += 1) {
    const claim = await serviceClient.rpc(
      "bluedeck_claim_stale_signup_cleanup",
      {
        p_limit: 50,
      },
    );
    if (claim.error) {
      infrastructureFailures += 1;
      logMaintenanceFailure("signup_claim", claim.error.code);
      break;
    }
    const rawRows = Array.isArray(claim.data) ? claim.data : [];
    const userIds = rawRows
      .map((row) =>
        typeof row === "object" && row && "user_id" in row
          ? String(row.user_id)
          : "",
      )
      .filter(isUuid);
    if (userIds.length !== rawRows.length) infrastructureFailures += 1;
    claimed += userIds.length;
    const results = await mapWithConcurrency(userIds, 3, async (userId) => {
      try {
        const result = await serviceClient.auth.admin.deleteUser(userId, false);
        if (result.error) {
          logMaintenanceFailure(
            "signup_delete",
            String(result.error.status || "unknown"),
          );
          return false;
        }
        return true;
      } catch {
        logMaintenanceFailure("signup_delete", "network_error");
        return false;
      }
    });
    deleted += results.filter(Boolean).length;
    if (rawRows.length < 50) break;
  }

  return {
    claimed,
    deleted,
    retrying: claimed - deleted,
    infrastructureFailures,
  };
}

function hasValidCronAuthorization(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim() || "";
  if (
    !secret ||
    (process.env.NODE_ENV === "production" && secret.length < 32)
  ) {
    return false;
  }
  const authorization = request.headers.get("authorization") || "";
  const expected = `Bearer ${secret}`;
  const providedBuffer = Buffer.from(authorization);
  const expectedBuffer = Buffer.from(expected);
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
}

function readNonNegativeInteger(value: unknown, key: string) {
  if (!value || typeof value !== "object" || !(key in value)) return 0;
  const candidate = Number((value as Record<string, unknown>)[key]);
  return Number.isSafeInteger(candidate) && candidate >= 0 ? candidate : 0;
}

function privateJson(body: object, status: number) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
