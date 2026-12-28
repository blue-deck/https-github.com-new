import { isCanonicalUuid } from "../../../../lib/activeBearerClaims";
import {
  administratorFailure,
  authenticateAdministrator,
} from "../../../../lib/administratorServer";
import { readMemberJson } from "../../../../lib/memberRequestServer";
import { invalidRequest } from "../../../../lib/memberSubjectsServer";
import { privateNextResponse } from "../../../../lib/privateApiResponse";
import {
  supportMessageActions,
  type SupportMessageAction,
} from "../../../../lib/supportMessages";

export const runtime = "nodejs";

/** Two administrators can work on the same message: the later one changes nothing. */
const changes: Record<SupportMessageAction, { from: string[]; to: string }> = {
  read: { from: ["unread"], to: "read" },
  archive: { from: ["unread", "read"], to: "archived" },
  restore: { from: ["archived"], to: "read" },
};

/** Marks a support message as read, or moves it into the archive and back. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ messageId: string }> },
) {
  const member = await authenticateAdministrator(
    request,
    "support-message",
    240,
  );
  if ("response" in member) return member.response;

  const { messageId } = await params;
  const body = await readMemberJson(request, 1_024);
  if ("response" in body) return body.response;
  const action = supportMessageActions.find(
    (known) => known === body.value.action,
  );
  if (!action || !isCanonicalUuid(messageId)) return invalidRequest();

  const { from, to } = changes[action];
  const { error } = await member.service
    .from("contact_messages")
    .update({ status: to })
    .eq("id", messageId)
    .in("status", from);
  return error
    ? administratorFailure("support_message_not_changed", { code: error.code })
    : privateNextResponse.json({ ok: true });
}
