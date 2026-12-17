import { NextRequest } from "next/server";
import {
  adminEmployerClients,
  logEmployerAccessError,
} from "../../../../lib/employerAccessServer";
import { privateNextResponse as NextResponse } from "../../../../lib/privateApiResponse";
import { consumeRequestRateLimit } from "../../../../lib/requestRateLimitServer";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const clients = await adminEmployerClients(request);
  if ("error" in clients) {
    return NextResponse.json(
      { ok: false, error: clients.error },
      { status: clients.status },
    );
  }

  const limit = consumeRequestRateLimit(
    `admin-employer-access:summary:user:${clients.adminUser.id}`,
    240,
    10 * 60 * 1_000,
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const { count, error } = await clients.serviceClient
    .from("employer_access")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) {
    logEmployerAccessError("administrator_summary_load_failed", error, {
      actorUserId: clients.adminUser.id,
    });
    return NextResponse.json(
      { ok: false, error: "Pending requests could not be counted." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, pending: count || 0 });
}
