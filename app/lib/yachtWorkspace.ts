import { isBlueDeckCountryCode } from "./countries";
import type { CrewInvitation, CrewPastYacht, CrewYacht } from "./crewWorkspace";
import { isYachtType, type YachtType } from "./yachtTypes";

/** What somebody is on a yacht: the captain who added it, or its crew. */
export type YachtPlace = "captain" | "crew";

export type YachtWorkspaceCard = {
  id: string;
  name: string;
  yachtType: YachtType | null;
  model: string | null;
  crewSize: number | null;
  flag: string | null;
  photoUrl: string | null;
};

/** The page with all yachts of an account. */
export type YachtList = {
  /** Those it added, the newest first. */
  yachts: YachtWorkspaceCard[];
  canAddYacht: boolean;
  crewId: string | null;
  invitations: CrewInvitation[];
  /** Those it works on. */
  onBoard: CrewYacht[];
  past: CrewPastYacht[];
};

export type YachtWorkspaceDetails = {
  name: string;
  yachtType: YachtType;
  model: string;
  crewSize: number;
  flag: string;
};

export function parseYachtWorkspaceDetails(
  input: Record<string, unknown>,
  existingFlag?: string | null,
):
  | { ok: true; value: YachtWorkspaceDetails }
  | { ok: false; error: string; code: string } {
  const name = cleanText(input.name);
  const model = cleanText(input.model);
  const yachtType = cleanText(input.yachtType);
  const rawCrewSize =
    typeof input.crewSize === "number"
      ? String(input.crewSize)
      : cleanText(input.crewSize);
  const rawFlag = cleanText(input.flag);
  const flag = isBlueDeckCountryCode(rawFlag)
    ? rawFlag.toUpperCase()
    : existingFlag && rawFlag === existingFlag.trim()
      ? existingFlag
      : rawFlag;

  if (!name || name.length > 120) {
    return {
      ok: false,
      error: "Enter a yacht name of 1 to 120 characters.",
      code: "invalid_name",
    };
  }
  if (!isYachtType(yachtType)) {
    return {
      ok: false,
      error: "Choose a yacht type.",
      code: "invalid_yacht_type",
    };
  }
  if (!model || model.length > 120) {
    return {
      ok: false,
      error: "Enter a model of 1 to 120 characters.",
      code: "invalid_model",
    };
  }
  if (!/^\d{1,3}$/.test(rawCrewSize)) {
    return {
      ok: false,
      error: "Enter a crew size from 0 to 999.",
      code: "invalid_crew_size",
    };
  }
  // Historical yachts stored free-text flags. Keep an unchanged legacy value
  // readable/editable, while requiring the shared country picker for new flags.
  if (
    !isBlueDeckCountryCode(flag) &&
    (!existingFlag || flag !== existingFlag)
  ) {
    return { ok: false, error: "Choose a yacht flag.", code: "invalid_flag" };
  }
  return {
    ok: true,
    value: { name, yachtType, model, crewSize: Number(rawCrewSize), flag },
  };
}

export function isYachtPhotoPath(
  path: unknown,
  ownerId: string,
  yachtId: string,
): path is string {
  if (typeof path !== "string") return false;
  const prefix = `${ownerId}/${yachtId}/`;
  return (
    path.startsWith(prefix) &&
    /^[a-f0-9-]{36}\.(jpg|png|webp|avif)$/.test(path.slice(prefix.length))
  );
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
