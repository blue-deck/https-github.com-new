import { loadAccountCopy } from "../../../lib/accountCopyServer";
import { logAccountFailure } from "../../../lib/accountServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** A copy of everything BlueDeck holds about the member who asks. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`account-copy:${user.id}`, 10, 3_600_000);
  if (limited) return limited;

  try {
    return privateNextResponse.json(await loadAccountCopy(service, user.id));
  } catch (error) {
    logAccountFailure("copy_not_loaded", error);
    return apiFailure(
      "Your data could not be collected. Please try again.",
      500,
    );
  }
}
