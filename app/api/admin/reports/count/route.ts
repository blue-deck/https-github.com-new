import { administratorFailure } from "../../../../lib/administratorServer";
import { isPlatformAdmin } from "../../../../lib/employerAccess";
import {
  authenticateMember,
  memberRateLimit,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";

export const runtime = "nodejs";

/** How many reports wait for a decision. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `admin-reports:count:${member.user.id}`,
    240,
    10 * 60 * 1_000,
  );
  if (limited) return limited;
  if (!isPlatformAdmin(member.user.app_metadata)) {
    return administratorFailure("report_count_denied", { code: "42501" });
  }

  const { data, error } = await member.service.rpc(
    "bluedeck_count_open_reports",
  );
  if (error) return administratorFailure("report_count_failed", error);
  return privateNextResponse.json({ ok: true, count: Number(data) || 0 });
}
