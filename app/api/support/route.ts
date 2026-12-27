import { logAccountFailure } from "../../lib/accountServer";
import { validateContactForm } from "../../lib/contactForm";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../lib/memberRequestServer";
import { privateNextResponse } from "../../lib/privateApiResponse";

export const dynamic = "force-dynamic";

/**
 * A message from a signed-in member. Who writes is known from the account, so
 * there is no name, no address and no security check to fill in. Visitors
 * write through /api/contact.
 */
export async function POST(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`support:${user.id}`, 5, 15 * 60_000);
  if (limited) return limited;

  const body = await readMemberJson(request, 16 * 1024);
  if ("response" in body) return body.response;
  const { topic, message, language } = body.value;
  const name = user.user_metadata?.full_name;
  const form = validateContactForm({
    name: typeof name === "string" && name.trim() ? name : user.email,
    email: user.email,
    topic,
    message,
    language,
  });
  if (!form.ok) {
    return form.field === "message"
      ? apiFailure("Write your message.", 400, "invalid_message")
      : apiFailure("Choose a subject.", 400, "invalid_topic");
  }

  const { value } = form;
  const { error } = await service.rpc("submit_contact_message", {
    p_name: value.name,
    p_email: value.email,
    p_topic: value.topic,
    p_message: value.message,
    p_language: value.language,
  });
  if (!error) return privateNextResponse.json({ sent: true });
  if (error.code === "P0001") {
    return apiFailure(
      "You have written several times already. Please try again later.",
      429,
      "rate_limited",
    );
  }
  logAccountFailure("support_message_not_saved", error);
  return apiFailure(
    "Your message could not be sent. Please try again or write to info@bluedeck.app.",
    500,
  );
}
