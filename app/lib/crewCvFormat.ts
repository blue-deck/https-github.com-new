// Client-safe helpers shared by the Crew CV loader (server) and the Crew CV
// view (browser). Nothing here reads private data or environment values.

export type CrewCvRow = Record<string, unknown>;

export type CrewCvDocumentData = {
  profile: CrewCvRow;
  documents: CrewCvRow[];
  experiences: CrewCvRow[];
  references: CrewCvRow[];
};

export type CrewPortalGalleryPhoto = {
  id: string;
  imageUrl: string;
};

export type CrewPortalGalleryData = {
  profile: CrewCvRow;
  photos: CrewPortalGalleryPhoto[];
};

export const experienceMetadataPrefix = "__BLUDECK_EXPERIENCE_META__";
export const otherWorkExperienceMarker = "__BLUDECK_OTHER_WORK__";

export function text(row: CrewCvRow, key: string) {
  const value = row[key];
  return typeof value === "string" ? value.trim() : "";
}

export function stringArray(value: unknown) {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  }

  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

export function primaryPosition(profile: CrewCvRow) {
  return stringArray(profile.current_positions)[0] || text(profile, "current_position") || "Yacht Crew";
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export function splitExperienceDescription(value: string): { description: string; meta: Record<string, string> } {
  if (!value.startsWith(experienceMetadataPrefix)) return { description: value, meta: {} };
  const lineBreak = value.indexOf("\n");
  const metaText = value.slice(experienceMetadataPrefix.length, lineBreak === -1 ? undefined : lineBreak).trim();
  const description = lineBreak === -1 ? "" : value.slice(lineBreak + 1);

  try {
    const meta = JSON.parse(metaText) as Record<string, unknown>;
    return {
      description,
      meta: {
        yacht_type: typeof meta.yacht_type === "string" ? meta.yacht_type.trim() : "",
        yacht_program: typeof meta.yacht_program === "string" ? meta.yacht_program.trim() : "",
        yacht_size: typeof meta.yacht_size === "string" ? meta.yacht_size.trim() : "",
        location: typeof meta.location === "string" ? meta.location.trim() : "",
      },
    };
  } catch {
    return { description, meta: {} };
  }
}

export function cvContactHref(kind: "phone" | "email", value: string) {
  if (kind === "phone") {
    if (!/^\+?[\d\s().-]+$/.test(value)) return undefined;
    const number = value.replace(/[^\d+]/g, "");
    return /^\+?\d{5,20}$/.test(number) ? `tel:${number}` : undefined;
  }
  return /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(value)
    ? `mailto:${encodeURIComponent(value).replace(/%40/g, "@")}`
    : undefined;
}

export function crewCvMediaUrl(
  crewId: string,
  kind: "avatar" | "experience" | "portfolio",
  id?: string,
) {
  const search = new URLSearchParams({ kind });
  if (id) search.set("id", id);
  return `/api/find-crew/${encodeURIComponent(crewId)}/media?${search.toString()}`;
}
