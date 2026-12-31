import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { noteFailure } from "./siteErrorsServer";

/** The same places as in the table of the database; see tests/storedFiles. */
export const emptiedBuckets: ReadonlySet<string> = new Set([
  "crew-documents",
  "crew-portfolio",
  "documents",
  "task-photos",
  "yacht-documents",
  "yacht-photos",
  "yacht-records",
]);

type DeletionLease = {
  queue_id: number;
  bucket_id: string;
  object_name: string;
  lease_token: string;
};

/**
 * Removes the files whose records are already gone. The nightly job runs it;
 * a deletion runs it once right away so that people's files do not wait.
 */
export async function drainStorageDeletions(
  serviceClient: SupabaseClient,
  deadline: number,
) {
  const workerId = randomUUID();
  let claimed = 0;
  let deleted = 0;
  let infrastructureFailures = 0;

  for (let batch = 0; batch < 5 && Date.now() < deadline; batch += 1) {
    const claim = await serviceClient.rpc("bluedeck_claim_storage_deletions", {
      p_worker_id: workerId,
      p_limit: 100,
    });
    if (claim.error) {
      infrastructureFailures += 1;
      logMaintenanceFailure("storage_claim", claim.error);
      break;
    }
    const leases = Array.isArray(claim.data)
      ? (claim.data as DeletionLease[])
      : [];
    claimed += leases.length;
    const results = await mapWithConcurrency(leases, 6, async (lease) =>
      removeLeasedObject(serviceClient, lease),
    );
    deleted += results.filter(Boolean).length;
    if (leases.length < 100) break;
  }

  return {
    claimed,
    deleted,
    retrying: claimed - deleted,
    infrastructureFailures,
  };
}

async function removeLeasedObject(
  serviceClient: SupabaseClient,
  lease: DeletionLease,
) {
  try {
    return await removeLeasedObjectUnchecked(serviceClient, lease);
  } catch (error) {
    logMaintenanceFailure("storage_delete", error);
    try {
      await finishDeletion(serviceClient, lease, false, "network_error");
    } catch (problem) {
      logMaintenanceFailure("storage_finish", problem);
    }
    return false;
  }
}

async function removeLeasedObjectUnchecked(
  serviceClient: SupabaseClient,
  lease: DeletionLease,
) {
  if (!isValidLease(lease)) {
    await finishDeletion(serviceClient, lease, false, "invalid_queue_record");
    return false;
  }

  const leaseState = await serviceClient.rpc(
    "bluedeck_storage_deletion_lease_state",
    {
      p_queue_id: lease.queue_id,
      p_lease_token: lease.lease_token,
    },
  );
  if (leaseState.error || leaseState.data === "invalid") {
    await finishDeletion(
      serviceClient,
      lease,
      false,
      "lease_state_unavailable",
    );
    return false;
  }
  if (leaseState.data === "gone" || leaseState.data === "replaced") {
    return finishDeletion(serviceClient, lease, true, "");
  }
  if (leaseState.data !== "current") {
    await finishDeletion(serviceClient, lease, false, "invalid_lease_state");
    return false;
  }

  const removal = await serviceClient.storage
    .from(lease.bucket_id)
    .remove([lease.object_name]);
  if (removal.error) {
    await finishDeletion(
      serviceClient,
      lease,
      false,
      storageErrorCode(removal.error),
    );
    return false;
  }

  const finalized = await finishDeletion(serviceClient, lease, true, "");
  if (finalized) return true;

  // A nominal Storage response is not enough: the database RPC verifies the
  // exact object row disappeared before acknowledging the outbox item.
  await finishDeletion(serviceClient, lease, false, "object_still_present");
  return false;
}

async function finishDeletion(
  serviceClient: SupabaseClient,
  lease: DeletionLease,
  succeeded: boolean,
  errorCode: string,
) {
  if (!Number.isSafeInteger(lease.queue_id) || !isUuid(lease.lease_token)) {
    return false;
  }
  const result = await serviceClient.rpc("bluedeck_finish_storage_deletion", {
    p_queue_id: lease.queue_id,
    p_lease_token: lease.lease_token,
    p_succeeded: succeeded,
    p_error_code: errorCode,
  });
  if (result.error) {
    logMaintenanceFailure("storage_finish", result.error);
    return false;
  }
  return result.data === true;
}

function isValidLease(value: DeletionLease) {
  return Boolean(
    value &&
    Number.isSafeInteger(value.queue_id) &&
    emptiedBuckets.has(value.bucket_id) &&
    isUuid(value.lease_token) &&
    value.object_name.length >= 1 &&
    value.object_name.length <= 1024 &&
    !value.object_name.includes("..") &&
    /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(value.object_name),
  );
}

function storageErrorCode(error: { statusCode?: string | number }) {
  const status = String(error.statusCode || "unknown")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 32);
  return `storage_${status || "unknown"}`;
}

export async function mapWithConcurrency<T, R>(
  values: T[],
  concurrency: number,
  operation: (value: T) => Promise<R>,
) {
  const results = new Array<R>(values.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, async () => {
      while (cursor < values.length) {
        const index = cursor;
        cursor += 1;
        results[index] = await operation(values[index]);
      }
    }),
  );
  return results;
}

export function logMaintenanceFailure(stage: string, error: unknown) {
  noteFailure("maintenance", stage, error);
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}
