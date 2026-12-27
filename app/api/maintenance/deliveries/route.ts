import { createClient } from "@supabase/supabase-js";
import {
  announceNewJobPosts,
  deliverWaiting,
} from "../../../lib/deliveriesServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { resolveSupabaseUrl } from "../../../lib/supabaseConfig";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * The database asks for a round of delivery as soon as something is due (see
 * private.bluedeck_wake_deliveries). It shows the key it keeps for that.
 */
export async function POST(request: Request) {
  const key =
    request.headers
      .get("authorization")
      ?.match(/^Bearer ([0-9a-f]{64})$/)?.[1] || "";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  if (!key) return answer({ ok: false, error: "Unauthorized." }, 401);
  if (!url || !serviceKey) {
    return answer({ ok: false, error: "Deliveries are unavailable." }, 503);
  }

  const service = createClient(resolveSupabaseUrl(url), serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const allowed = await service.rpc("bluedeck_is_wake_key", { p_key: key });
  if (allowed.error) {
    return answer({ ok: false, error: "Deliveries are unavailable." }, 503);
  }
  if (allowed.data !== true) {
    return answer({ ok: false, error: "Unauthorized." }, 401);
  }

  await announceNewJobPosts(service);
  const counts = await deliverWaiting(service, Date.now() + 25_000);
  return answer({ ok: true, ...counts }, 200);
}

function answer(body: object, status: number) {
  return privateNextResponse.json(body, { status });
}
