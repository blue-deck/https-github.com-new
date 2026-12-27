import { isCanonicalUuid } from "../../../lib/activeBearerClaims";
import {
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import {
  memberActionFailed,
  subjectFailure,
} from "../../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ blockId: string }> };

/** Ends a block. What it ended before does not come back. */
export async function DELETE(request: Request, context: RouteContext) {
  const blockId = (await context.params).blockId.toLowerCase();
  if (!isCanonicalUuid(blockId)) return subjectFailure("not_found");
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `blocks:change:${member.user.id}`,
    60,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  // A block that is already gone is what was asked for.
  const { error } = await member.service.rpc("bluedeck_unblock_member", {
    p_user_id: member.user.id,
    p_block_id: blockId,
  });
  return error
    ? memberActionFailed("block_not_removed", error)
    : privateNextResponse.json({ ok: true });
}
