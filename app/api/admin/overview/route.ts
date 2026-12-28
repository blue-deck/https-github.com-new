import {
  administratorFailure,
  authenticateAdministrator,
} from "../../../lib/administratorServer";
import type { AdminOverview } from "../../../lib/adminReports";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const runtime = "nodejs";

/** How much waits for the administrators. */
export async function GET(request: Request) {
  const member = await authenticateAdministrator(request, "overview", 240);
  if ("response" in member) return member.response;

  const [reports, messages, siteErrors] = await Promise.all([
    member.service.rpc("bluedeck_count_open_reports"),
    member.service
      .from("contact_messages")
      .select("id", { count: "exact", head: true })
      .eq("status", "unread"),
    member.service.rpc("bluedeck_count_site_errors"),
  ]);
  const failure = reports.error || messages.error || siteErrors.error;
  if (failure) return administratorFailure("overview_not_loaded", failure);
  const overview: AdminOverview = {
    reports: Number(reports.data) || 0,
    messages: messages.count || 0,
    siteErrors: Number(siteErrors.data) || 0,
  };
  return privateNextResponse.json({ ok: true, ...overview });
}
