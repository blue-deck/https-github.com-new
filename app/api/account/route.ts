import {
  loadAccountSettings,
  logAccountFailure,
} from "../../lib/accountServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
  refusedWordsFailure,
} from "../../lib/memberRequestServer";
import { privateNextResponse } from "../../lib/privateApiResponse";
import { hasRefusedWords } from "../../lib/refusedWords";

export const dynamic = "force-dynamic";

/** What the settings page shows. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;

  try {
    return privateNextResponse.json(
      await loadAccountSettings(member.service, member.user),
    );
  } catch (error) {
    logAccountFailure("settings_not_loaded", error);
    return apiFailure("Your settings could not be loaded.", 500);
  }
}

/** Changes the name everywhere it is shown. */
export async function PATCH(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`account:${user.id}`, 20, 600_000);
  if (limited) return limited;

  const body = await readMemberJson(request, 4 * 1024);
  if ("response" in body) return body.response;
  const name =
    typeof body.value.name === "string"
      ? body.value.name.replace(/\s+/g, " ").trim()
      : "";
  if (name.length < 2 || name.length > 120) {
    return apiFailure("Enter your name and surname.", 400, "invalid_name");
  }

  const { data, error } = await service.rpc("bluedeck_change_account_name", {
    p_user_id: user.id,
    p_full_name: name,
  });
  if (hasRefusedWords(error)) return refusedWordsFailure();
  if (error || data !== true) {
    logAccountFailure("name_not_changed", error);
    return apiFailure("Your name could not be saved. Please try again.", 500);
  }
  return privateNextResponse.json({ name });
}
