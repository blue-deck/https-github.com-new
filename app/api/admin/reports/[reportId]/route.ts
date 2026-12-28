import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import { administratorFailure } from "../../../../lib/administratorServer";
import {
  decisionNoteLimit,
  reportDecisions,
} from "../../../../lib/adminReports";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { invalidRequest } from "../../../../lib/memberSubjectsServer";
import { renewHomePage } from "../../../../lib/pageRenewal";
import { privateNextResponse } from "../../../../lib/privateApiResponse";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ reportId: string }> };

/** Decides about a report, or takes a measure back. */
export async function PATCH(request: Request, context: RouteContext) {
  const reportId = (await context.params).reportId.toLowerCase();
  if (!isCanonicalUuid(reportId)) return reportNotFound();
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `admin-reports:change:${member.user.id}`,
    120,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const body = await readMemberJson(request, 4 * 1_024);
  if ("response" in body) return body.response;
  const { decision, note = "" } = body.value;
  const known = reportDecisions.find((value) => value === decision);
  if (!known || typeof note !== "string") return invalidRequest();

  const { data, error } = await member.service.rpc("bluedeck_decide_report", {
    p_admin_user_id: member.user.id,
    p_report_id: reportId,
    p_decision: known,
    p_note: note.replace(/\0/g, "").trim().slice(0, decisionNoteLimit),
  });
  if (error) return administratorFailure("report_decision_failed", error);
  if (data?.ok === true) {
    // A job post may be gone, or be back.
    renewHomePage();
    return privateNextResponse.json({ ok: true });
  }
  if (data?.reason === "not_found") return reportNotFound();
  return data?.reason === "administrator"
    ? apiFailure(
        "An administrator account cannot be suspended.",
        409,
        "administrator",
      )
    : apiFailure(
        "This report was already decided. Load the page again.",
        409,
        "already_decided",
      );
}

function reportNotFound() {
  return apiFailure("This report no longer exists.", 404, "not_found");
}
