import { isCanonicalUuid } from "../../../lib/activeBearerClaims";
import {
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import {
  invalidRequest,
  memberActionFailed,
} from "../../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ alertId: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  const { alertId } = await context.params;
  if (!isCanonicalUuid(alertId)) return invalidRequest();
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `job-alerts:${member.user.id}`,
    60,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const { error } = await member.service.rpc("bluedeck_delete_job_alert", {
    p_user_id: member.user.id,
    p_alert_id: alertId,
  });
  return error
    ? memberActionFailed("job_alert_not_deleted", error)
    : privateNextResponse.json({ ok: true });
}
