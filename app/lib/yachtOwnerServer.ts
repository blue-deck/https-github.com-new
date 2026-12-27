import "server-only";

import { isCanonicalUuid } from "./activeBearerClaims";
import {
  apiFailure,
  authenticateMember,
  type MemberRequest,
} from "./memberRequestServer";
import type { YachtWorkspaceCard } from "./yachtWorkspace";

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

/**
 * The registered captain of one yacht. A place on the crew list never proves
 * the right to manage a yacht, so every management route starts here.
 */
export async function authenticateYachtOwner(
  request: Request,
  rawYachtId: string,
): Promise<(MemberRequest & { yacht: OwnedYacht }) | { response: Response }> {
  const yachtId = rawYachtId.trim().toLowerCase();
  if (!isCanonicalUuid(yachtId)) return { response: yachtNotFound() };

  const member = await authenticateMember(request);
  if ("response" in member) return member;

  const { data, error } = await member.service
    .from("yachts")
    .select(ownedYachtColumns)
    .eq("id", yachtId)
    .maybeSingle();
  if (error) {
    logYachtFailure("yacht_lookup_failed", error, yachtId);
    return {
      response: apiFailure("Yacht access could not be verified.", 500),
    };
  }
  if (!data) return { response: yachtNotFound() };
  const yacht = data as unknown as OwnedYacht;
  if (yacht.owner_id !== member.user.id) {
    return {
      response: apiFailure(
        "Only the captain who added this yacht can manage it.",
        403,
        "captain_only",
      ),
    };
  }
  return { ...member, yacht };
}

export function yachtNotFound() {
  return apiFailure("Yacht not found.", 404, "not_found");
}

export function logYachtFailure(
  event: string,
  error: unknown,
  yachtId?: string,
) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code).slice(0, 40)
      : undefined;
  console.error("[yacht]", { event, yachtId, code });
}
