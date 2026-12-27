import { logAccountFailure } from "../../../lib/accountServer";
import { isEmailAddress } from "../../../lib/emailAddress";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { authConfirmUrl } from "../../../lib/site";
import { resolveSupabaseUrl } from "../../../lib/supabaseConfig";

/**
 * Asks for another sign-in address. It takes effect once the links in both
 * mailboxes have been opened; asking again for the same address sends them
 * again.
 */
export async function POST(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { user, token } = member;

  const body = await readMemberJson(request, 4 * 1024);
  if ("response" in body) return body.response;
  const email =
    typeof body.value.email === "string"
      ? body.value.email.trim().toLowerCase()
      : "";
  if (!isEmailAddress(email)) return invalidAddress();
  if (email === user.email?.toLowerCase()) {
    return apiFailure("This is already your address.", 400, "same_email");
  }
  const limited = memberRateLimit(`account-email:${user.id}`, 5, 3_600_000);
  if (limited) return limited;

  const answer = await askForEmail(token, email);
  // Whether somebody else uses an address stays between them and BlueDeck.
  if (answer.ok || answer.code === "email_exists") {
    return privateNextResponse.json({ sentTo: email });
  }
  if (answer.status === 429) {
    return apiFailure(
      "Links were sent a moment ago. Please wait a minute and try again.",
      429,
      "rate_limited",
    );
  }
  if (
    answer.code === "email_address_invalid" ||
    answer.code === "validation_failed"
  ) {
    return invalidAddress();
  }
  logAccountFailure("email_change_failed", answer);
  return apiFailure("The links could not be sent. Please try again.", 503);
}

/** The member's own request, sent with their session. */
async function askForEmail(token: string, email: string) {
  const address = new URL(
    "/auth/v1/user",
    resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
  );
  address.searchParams.set("redirect_to", authConfirmUrl("/settings", "email"));
  try {
    const response = await fetch(address, {
      method: "PUT",
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const answer: { error_code?: unknown } | null = await response
      .json()
      .catch(() => null);
    return {
      ok: response.ok,
      status: response.status,
      code: typeof answer?.error_code === "string" ? answer.error_code : "",
    };
  } catch {
    return { ok: false, status: 0, code: "unreachable" };
  }
}

function invalidAddress() {
  return apiFailure("Enter a valid e-mail address.", 400, "invalid_email");
}
