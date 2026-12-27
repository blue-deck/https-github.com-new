import type { NextRequest } from "next/server";
import { administratorFailure } from "../../../lib/administratorServer";
import {
  adminReportListSize,
  type AdminReport,
  type AdminReportList,
} from "../../../lib/adminReports";
import {
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

/** What members reported: open ones, or with `status=closed` the decided ones. */
export async function GET(request: NextRequest) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `admin-reports:list:${member.user.id}`,
    240,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const { data, error } = await member.service.rpc(
    "bluedeck_list_reports_for_admin",
    {
      p_admin_user_id: member.user.id,
      p_status:
        request.nextUrl.searchParams.get("status") === "closed"
          ? "closed"
          : "open",
      p_limit: adminReportListSize + 1,
    },
  );
  if (error) return administratorFailure("report_list_failed", error);

  const found = data as AdminReport[];
  const list: AdminReportList = {
    reports: found.slice(0, adminReportListSize),
    more: found.length > adminReportListSize,
  };
  return privateNextResponse.json({ ok: true, ...list });
}
