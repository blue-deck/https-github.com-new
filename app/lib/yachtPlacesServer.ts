import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

const placed = ["yacht_work_orders", "yacht_equipment", "yacht_items"] as const;

/** Places on this yacht that somebody has named, the most frequent first. */
export async function loadYachtPlaces(
  service: SupabaseClient,
  yachtId: string,
) {
  const answers = await Promise.all(
    placed.map((table) =>
      service
        .from(table)
        .select("place")
        .eq("yacht_id", yachtId)
        .neq("place", "")
        .order("created_at", { ascending: false })
        .limit(500),
    ),
  );
  const counts = new Map<string, number>();
  for (const { data, error } of answers) {
    if (error) throw error;
    for (const { place } of data || []) {
      counts.set(place, (counts.get(place) || 0) + 1);
    }
  }
  return [...counts]
    .sort((first, second) => second[1] - first[1])
    .slice(0, 30)
    .map(([place]) => place);
}
