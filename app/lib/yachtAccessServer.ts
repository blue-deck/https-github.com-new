import "server-only";

import { isCanonicalUuid } from "./activeBearerClaims";
import {
  apiFailure,
  authenticateMember,
  type MemberRequest,
} from "./memberRequestServer";
import { privateNextResponse } from "./privateApiResponse";
import { noteFailure } from "./siteErrorsServer";
import type { YachtPlace, YachtWorkspaceCard } from "./yachtWorkspace";

export type OwnedYacht = {
  id: string;
  owner_id: string;
  name: string | null;
  yacht_type: YachtWorkspaceCard["yachtType"];
  model: string | null;
  crew_size: number | null;
  flag: string | null;
  photo_path: string | null;
};

export const ownedYachtColumns =
  "id,owner_id,name,yacht_type,model,crew_size,flag,photo_path";

/** Somebody who belongs to a yacht, and what they are there. */
export type YachtMember = MemberRequest & {
  yacht: OwnedYacht;
  place: YachtPlace;
  /** The own crew profile: work is given to it. */
  profileId: string;
  /** The place on the crew list; the captain has none. */
  membership: {
    id: string;
    position: string;
    department: string;
    since: string;
  } | null;
};

type Refusal = { response: Response };

/**
 * Whoever is on board of one yacht: the captain who added it, or its crew.
 * Every address of a yacht starts here. For everybody else the yacht does not
 * exist.
 */
export async function authenticateYachtMember(
  request: Request,
  rawYachtId: string,
): Promise<YachtMember | Refusal> {
  const yachtId = rawYachtId.trim().toLowerCase();
  if (!isCanonicalUuid(yachtId)) return { response: yachtNotFound() };

  const member = await authenticateMember(request);
  if ("response" in member) return member;

  const { data, error } = await member.service.rpc("bluedeck_open_yacht", {
    p_user_id: member.user.id,
    p_yacht_id: yachtId,
  });
  if (error) {
    logYachtFailure("yacht_lookup_failed", error, yachtId);
    return {
      response: apiFailure("Yacht access could not be verified.", 500),
    };
  }
  if (!data) return { response: yachtNotFound() };
  return {
    ...member,
    yacht: data.yacht,
    place: data.place === "captain" ? "captain" : "crew",
    profileId: data.profileId || "",
    membership: data.membership,
  };
}

/** What only the captain of a yacht may do. */
export async function authenticateYachtOwner(
  request: Request,
  rawYachtId: string,
): Promise<YachtMember | Refusal> {
  const member = await authenticateYachtMember(request, rawYachtId);
  if ("response" in member || member.place === "captain") return member;
  return {
    response: apiFailure(
      "Only the captain who added this yacht can manage it.",
      403,
      "captain_only",
    ),
  };
}

/** Answers whoever is on board with what `load` finds; null is nothing. */
export async function readYacht(
  request: Request,
  rawYachtId: string,
  load: (member: YachtMember) => Promise<object | null>,
  whom: "everybody" | "captain" = "everybody",
) {
  const member = await (
    whom === "captain" ? authenticateYachtOwner : authenticateYachtMember
  )(request, rawYachtId);
  if ("response" in member) return member.response;
  try {
    const found = await load(member);
    return found
      ? privateNextResponse.json({ ok: true, ...found })
      : recordFailure("not_found");
  } catch (error) {
    logYachtFailure("part_not_loaded", error, member.yacht.id);
    return apiFailure("This could not be loaded. Please try again.", 500);
  }
}

/** Why the database left a record of the yacht as it was. */
export function recordFailure(reason: unknown) {
  switch (reason) {
    case "not_allowed":
      return apiFailure(
        "Only the captain or whoever wrote this can change it.",
        403,
        "not_allowed",
      );
    case "person_left":
      return apiFailure(
        "This person is no longer on board.",
        409,
        "person_left",
      );
    case "limit":
      return apiFailure(
        "There is no room for more. Delete something first.",
        409,
        "limit",
      );
    default:
      return apiFailure(
        "This entry no longer exists.",
        404,
        "record_not_found",
      );
  }
}

export function yachtNotFound() {
  return apiFailure("Yacht not found.", 404, "not_found");
}

export function logYachtFailure(
  event: string,
  error: unknown,
  yachtId?: string,
) {
  noteFailure("yacht", event, error, { yachtId });
}
