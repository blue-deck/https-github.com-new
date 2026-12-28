import {
  administratorFailure,
  authenticateAdministrator,
} from "../../../lib/administratorServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import {
  supportMessageStep,
  type SupportMessage,
  type SupportMessageList,
} from "../../../lib/supportMessages";

export const runtime = "nodejs";

/** One answer of the database holds no more than 1,000 rows. */
const mostMessages = 999;

type StoredMessage = Pick<
  SupportMessage,
  "id" | "name" | "email" | "topic" | "language"
> & { message: string; created_at: string; status: string };

/** The latest support messages: those that came in, or those in the archive. */
export async function GET(request: Request) {
  const member = await authenticateAdministrator(
    request,
    "support-messages",
    240,
  );
  if ("response" in member) return member.response;

  const { searchParams } = new URL(request.url);
  const asked = Math.trunc(Number(searchParams.get("count")));
  const count = Math.min(asked > 0 ? asked : supportMessageStep, mostMessages);
  const { data, error } = await member.service
    .from("contact_messages")
    .select("id,name,email,topic,message,language,created_at,status")
    .in(
      "status",
      searchParams.get("archived") === "1" ? ["archived"] : ["unread", "read"],
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(count + 1);
  if (error) {
    // The words of the database could quote what somebody wrote.
    const { code } = error;
    return administratorFailure("support_messages_not_loaded", { code });
  }
  const list: SupportMessageList = {
    messages: (data as StoredMessage[])
      .slice(0, count)
      .map(({ message, created_at, status, ...rest }) => ({
        ...rest,
        text: message,
        sentAt: created_at,
        fresh: status === "unread",
      })),
    more: data.length > count,
  };
  return privateNextResponse.json({ ok: true, ...list });
}
