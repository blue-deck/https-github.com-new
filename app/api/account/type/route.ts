import { logAccountFailure, readAccountTies } from "../../../lib/accountServer";
import { isMarketplaceAccountRole } from "../../../lib/marketplaceCapabilities";
import {
  apiFailure,
  authenticateMember,
  memberRateLimit,
  readMemberJson,
} from "../../../lib/memberRequestServer";
import { privateNextResponse } from "../../../lib/privateApiResponse";
import { canonicalPosition, getPosition } from "../../../lib/yachtOperations";

/** Turns the account into another type, together with its position. */
export async function POST(request: Request) {
  const member = await authenticateMember(request);
  if ("response" in member) return member.response;
  const { service, user } = member;
  const limited = memberRateLimit(`account-type:${user.id}`, 10, 3_600_000);
  if (limited) return limited;

  const body = await readMemberJson(request, 4 * 1024);
  if ("response" in body) return body.response;
  const { role, position } = body.value;
  const chosen = typeof position === "string" ? getPosition(position) : null;
  if (!isMarketplaceAccountRole(role) || !chosen) {
    return apiFailure(
      "Choose an account type and a position.",
      400,
      "invalid_type",
    );
  }

  const { data, error } = await service.rpc("bluedeck_change_account_role", {
    p_user_id: user.id,
    p_role: role,
    p_position: canonicalPosition(chosen.title),
  });
  if (error || !data || (!data.ok && data.reason !== "open_work")) {
    logAccountFailure("type_not_changed", error || { code: data?.reason });
    return apiFailure(
      "Your account type could not be changed. Please try again.",
      500,
    );
  }
  if (!data.ok) {
    // Something was added since the page was opened; it shows what.
    return privateNextResponse.json(
      {
        ok: false,
        code: "open_work",
        error: "Finish your open work first. Then you can change the type.",
        ties: readAccountTies(data.ties),
      },
      { status: 409 },
    );
  }
  return privateNextResponse.json({ role: data.role, position: data.position });
}
