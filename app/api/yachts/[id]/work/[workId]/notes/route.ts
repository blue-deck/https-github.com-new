import { isCanonicalUuid } from "../../../../../../lib/activeBearerClaims";
import { deliverSoon } from "../../../../../../lib/deliveriesServer";
import {
  apiFailure,
  memberRateLimit,
  readMemberJson,
  refusedWordsFailure,
} from "../../../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../../../lib/privateApiResponse";
import { hasRefusedWords } from "../../../../../../lib/refusedWords";
import {
  authenticateYachtMember,
  logYachtFailure,
} from "../../../../../../lib/yachtAccessServer";
import { maximumWorkNote } from "../../../../../../lib/yachtWork";
import { workFailure } from "../../../../../../lib/yachtWorkServer";

type RouteContext = { params: Promise<{ id: string; workId: string }> };

/** Writes a note about a defect or work. The page makes its id. */
export async function POST(request: Request, context: RouteContext) {
  const { id: yachtId, workId } = await context.params;
  const member = await authenticateYachtMember(request, yachtId);
  if ("response" in member) return member.response;
  const { service, user, yacht } = member;

  const limited = memberRateLimit(`work:note:${user.id}`, 120, 600_000);
  if (limited) return limited;
  const body = await readMemberJson(request, 16 * 1024);
  if ("response" in body) return body.response;
  const { id, text } = body.value;
  const note = typeof text === "string" ? text.trim() : "";
  if (
    typeof id !== "string" ||
    !isCanonicalUuid(id) ||
    !note ||
    note.length > maximumWorkNote
  ) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }
  const work = workId.trim().toLowerCase();
  if (!isCanonicalUuid(work)) return workFailure("not_found");

  const { data, error } = await service.rpc("bluedeck_write_work_note", {
    p_user_id: user.id,
    p_id: work,
    p_note_id: id,
    p_text: note,
  });
  if (error) {
    if (hasRefusedWords(error)) return refusedWordsFailure();
    logYachtFailure("work_note_failed", error, yacht.id);
    return apiFailure("This could not be saved. Please try again.", 500);
  }
  if (data?.ok !== true) return workFailure(data?.reason);
  deliverSoon(service);
  return privateNextResponse.json({ ok: true }, { status: 201 });
}
