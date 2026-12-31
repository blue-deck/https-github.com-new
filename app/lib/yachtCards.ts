import "server-only";

import { photoLink } from "./photoLinksServer";
import type { OwnedYacht } from "./yachtAccessServer";
import { isYachtPhotoPath, type YachtWorkspaceCard } from "./yachtWorkspace";

/** Yachts as the pages show them, each with a link to its photo. */
export function yachtCards(rows: OwnedYacht[]): YachtWorkspaceCard[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.name || "",
    yachtType: row.yacht_type || null,
    model: row.model || null,
    crewSize: row.crew_size ?? null,
    flag: row.flag || null,
    photoUrl: isYachtPhotoPath(row.photo_path, row.owner_id, row.id)
      ? photoLink("yacht-photos", row.photo_path) || null
      : null,
  }));
}
