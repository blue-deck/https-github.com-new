import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import { administratorFailure } from "../../../../lib/administratorServer";
import { pauseReasonLimit } from "../../../../lib/adminYachts";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

/** Stops the captain of a yacht from inviting crew, with a reason, or allows it again. */
export async function PATCH(request: Request, context: RouteContext) {
  const yachtId = (await context.params).id.trim().toLowerCase();
  if (!isCanonicalUuid(yachtId)) {
    return apiFailure("Yacht not found.", 404, "not_found");
  }
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const limited = memberRateLimit(
    `admin-yachts:change:${member.user.id}`,
    60,
    10 * 60 * 1_000,
  );
  if (limited) return limited;

  const body = await readMemberJson(request, 2 * 1024);
  if ("response" in body) return body.response;
  const { paused, reason } = body.value;
  const note = typeof reason === "string" ? reason.trim() : "";
  if (typeof paused !== "boolean" || note.length > pauseReasonLimit) {
    return apiFailure("The request is not valid.", 400, "invalid_request");
  }

  const { data, error } = await member.service.rpc(
    "bluedeck_set_yacht_suspension",
    {
      p_admin_user_id: member.user.id,
      p_yacht_id: yachtId,
      p_suspended: paused,
      p_note: note,
    },
  );
  if (error) return administratorFailure("yacht_change_failed", error);
  if (data?.ok !== true) {
    if (data?.reason === "note_required") {
      return apiFailure("Write a short reason first.", 400, "note_required");
    }
    // An account that may not manage yachts has no invitations to pause.
    return data?.reason === "not_changed"
      ? apiFailure("This captain cannot invite crew.", 409, "not_changed")
      : apiFailure("Yacht not found.", 404, "not_found");
  }
  return privateNextResponse.json({ ok: true });
}
