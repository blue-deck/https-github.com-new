import { loadAccountOverview } from "../../../lib/accountOverviewServer";
import { logAccountFailure } from "../../../lib/accountServer";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";

/** What waits in every area of the signed-in account, for the dashboard. */
export async function GET(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`account-overview:${user.id}`, 240, 600_000);
  if (limited) return limited;

  try {
    const overview = await loadAccountOverview(service, user.id);
    return privateNextResponse.json({ ok: true, ...overview });
  } catch (error) {
    logAccountFailure("overview_not_loaded", error);
    return apiFailure(
      "Your dashboard could not be loaded. Please try again.",
      503,
    );
  }
}
