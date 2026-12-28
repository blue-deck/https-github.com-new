import "server-only";

import { createClient } from "@supabase/supabase-js";
import { consumeRequestRateLimit } from "./requestRateLimitServer";
import type { SiteErrorReport } from "./siteErrors";
import { resolveSupabaseUrl } from "./supabaseConfig";

/** Adds a fault to the list of the administrators, or counts it there. */
export async function saveSiteError(
  side: "browser" | "server",
  { place, message, detail, build }: SiteErrorReport,
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // When everything fails at once, a few lines a second tell enough. What
  // browsers send never uses up the room of the server.
  if (
    !url ||
    !serviceKey ||
    !consumeRequestRateLimit(`site-errors:save:${side}`, 60, 60 * 1_000).allowed
  ) {
    return;
  }
  try {
    const service = createClient(resolveSupabaseUrl(url), serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await service
      .rpc("bluedeck_note_site_error", {
        p_side: side,
        p_place: place,
        p_message: message,
        p_detail: detail,
        p_build: build,
      })
      .abortSignal(AbortSignal.timeout(5_000));
  } catch {
    // The database may be what fails. The hosting has a line of its own.
  }
}
