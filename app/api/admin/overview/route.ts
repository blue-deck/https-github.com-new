import { administratorFailure } from "../../../lib/administratorServer";
import type { AdminOverview } from "../../../lib/adminReports";
import { isPlatformAdmin } from "../../../lib/employerAccess";
import {
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

/** How much waits for the administrators. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `admin-overview:${member.user.id}`,
    240,
    10 * 60 * 1_000,
  );
  if (limited) return limited;
  if (!isPlatformAdmin(member.user.app_metadata)) {
    return administratorFailure("overview_denied", { code: "42501" });
  }

  const [reports, siteErrors] = await Promise.all([
    member.service.rpc("bluedeck_count_open_reports"),
    member.service.rpc("bluedeck_count_site_errors"),
  ]);
  const failure = reports.error || siteErrors.error;
  if (failure) return administratorFailure("overview_not_loaded", failure);
  const overview: AdminOverview = {
    reports: Number(reports.data) || 0,
    siteErrors: Number(siteErrors.data) || 0,
  };
  return privateNextResponse.json({ ok: true, ...overview });
}
