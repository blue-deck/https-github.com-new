import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import { administratorFailure } from "../../../../lib/administratorServer";
import {
  authenticateMember,
  memberRateLimit,
} from "../../../../lib/memberRequestServer";
import { invalidRequest } from "../../../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ errorId: string }> };

/** Somebody has looked after it. If it happens again it comes back. */
export async function DELETE(request: Request, context: RouteContext) {
  const { errorId } = await context.params;
  if (!isCanonicalUuid(errorId)) return invalidRequest();
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `admin-site-errors:change:${member.user.id}`,
    240,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const { error } = await member.service.rpc("bluedeck_forget_site_error", {
    p_admin_user_id: member.user.id,
    p_error_id: errorId,
  });
  return error
    ? administratorFailure("site_error_not_deleted", error)
    : privateNextResponse.json({ ok: true });
}
