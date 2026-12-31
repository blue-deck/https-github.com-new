import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { photoLink } from "./photoLinksServer";
import type { YachtMember } from "./yachtAccessServer";
import type { PhotoOwner, RecordPhoto } from "./yachtRecords";

const owners: Record<PhotoOwner["kind"], string> = {
  work: "work_order_id",
  equipment: "equipment_id",
  "service-record": "service_record_id",
  item: "item_id",
  log: "log_entry_id",
  expense: "expense_id",
};

/** The photos of these records, the oldest first. */
export async function loadRecordPhotos(
  { service, user, yacht, place }: YachtMember,
  kind: PhotoOwner["kind"],
  ids: readonly string[],
): Promise<Map<string, RecordPhoto[]>> {
  const owner = owners[kind];
  const found = new Map<string, RecordPhoto[]>();
  for (let start = 0; start < ids.length; start += 80) {
    const { data, error } = await service
      .from("yacht_record_photos")
      .select(`id,path,stage,added_by,${owner}`)
      .eq("yacht_id", yacht.id)
      .in(owner, ids.slice(start, start + 80))
      .order("created_at", { ascending: true })
      .limit(1000);
    if (error) throw error;
    for (const row of (data || []) as unknown as Array<
      Record<string, string>
    >) {
      const photos = found.get(row[owner]) || [];
      photos.push({
        id: row.id,
        link: photoLink("yacht-records", row.path),
        stage: row.stage === "after" ? "after" : "before",
        mayDelete: place === "captain" || row.added_by === user.id,
      });
      found.set(row[owner], photos);
    }
  }
  return found;
}

/** The first photo of each record stands for it in a list. */
export async function loadFirstPhotos(
  service: SupabaseClient,
  kind: PhotoOwner["kind"],
  ids: readonly string[],
): Promise<Map<string, string>> {
  const owner = owners[kind];
  const first = new Map<string, string>();
  for (let start = 0; start < ids.length; start += 80) {
    const { data, error } = await service
      .from("yacht_record_photos")
      .select(`path,${owner}`)
      .in(owner, ids.slice(start, start + 80))
      .order("created_at", { ascending: true })
      .limit(1000);
    if (error) throw error;
    for (const row of (data || []) as unknown as Array<
      Record<string, string>
    >) {
      if (!first.has(row[owner])) {
        first.set(row[owner], photoLink("yacht-records", row.path));
      }
    }
  }
  return first;
}
