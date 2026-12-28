import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../lib/memberRequestServer";
import { reportNoteLimit, reportReasons } from "../../lib/memberSubjects";
import {
  invalidRequest,
  memberActionFailed,
  readMemberSubject,
  subjectFailure,
} from "../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../lib/privateApiResponse";
import { noteFailure } from "../../lib/siteErrorsServer";

export const runtime = "nodejs";

/** Tells the administrator that something is wrong, and blocks on request. */
export async function POST(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `reports:${member.user.id}`,
    30,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const body = await readMemberJson(request, 8 * 1_024);
  if ("response" in body) return body.response;
  const subject = readMemberSubject(body.value);
  const reason = reportReasons.find((known) => known === body.value.reason);
  const { note = "", block = false } = body.value;
  if (!subject || typeof note !== "string" || typeof block !== "boolean") {
    return invalidRequest();
  }
  if (!reason) {
    return apiFailure("Choose a reason.", 400, "reason_required");
  }

  const report = await member.service.rpc("bluedeck_report_member", {
    p_user_id: member.user.id,
    ...subject,
    p_reason: reason,
    p_note: note.replace(/\0/g, "").trim().slice(0, reportNoteLimit),
  });
  if (report.error) return memberActionFailed("report_not_saved", report.error);
  if (report.data?.ok !== true) {
    return subjectFailure(
      report.data?.reason,
      "You have sent many reports today. Please write to us on the support page.",
    );
  }

  if (!block) return privateNextResponse.json({ ok: true, blockId: null });
  const blocked = await member.service.rpc("bluedeck_block_member", {
    p_user_id: member.user.id,
    ...subject,
  });
  if (blocked.error || blocked.data?.ok !== true) {
    noteFailure(
      "members",
      "reported_but_not_blocked",
      blocked.error || { code: blocked.data?.reason },
    );
    return apiFailure(
      "Your report has arrived, but this person could not be blocked. Please try to block them again.",
      500,
      "not_blocked",
    );
  }
  return privateNextResponse.json({ ok: true, blockId: blocked.data.blockId });
}
